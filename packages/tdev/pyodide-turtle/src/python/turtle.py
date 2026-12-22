"""Turtle graphics for Teaching Dev's Pyodide runtime, compatible with CPython's turtle module.

The module keeps the turtle state like CPython and sends drawing commands to the page,
which animates them. See https://docs.python.org/3/library/turtle.html
"""

import asyncio
import json
import math
import re
import sys
import time
import traceback

import webio
from _turtle_bridge import create_channel as _create_channel, load_icon as _load_icon

# The module-level functions that call the default screen and the default turtle, see the end of this file.
_SCREEN_FUNCTIONS = (
    'addshape', 'bgcolor', 'bye', 'clearscreen', 'colormode', 'delay', 'done', 'exitonclick', 'getshapes',
    'listen', 'mainloop', 'mode', 'numinput', 'onkey', 'onkeypress', 'onkeyrelease', 'onscreenclick',
    'ontimer', 'register_shape', 'resetscreen', 'screensize', 'setup', 'textinput', 'title', 'tracer',
    'turtles', 'update', 'window_height', 'window_width',
)
_TURTLE_FUNCTIONS = (
    'back', 'backward', 'begin_fill', 'bk', 'circle', 'clear', 'clearstamp', 'clearstamps', 'clone', 'color',
    'degrees', 'distance', 'dot', 'down', 'end_fill', 'fd', 'fillcolor', 'filling', 'forward', 'getscreen',
    'goto', 'heading', 'hideturtle', 'home', 'ht', 'isdown', 'isvisible', 'left', 'lt', 'onclick', 'pd',
    'pencolor', 'pendown', 'pensize', 'penup', 'pos', 'position', 'pu', 'radians', 'reset', 'right', 'rt',
    'seth', 'setheading', 'setpos', 'setposition', 'setx', 'sety', 'shape', 'shapesize', 'showturtle',
    'speed', 'st', 'stamp', 'teleport', 'towards', 'turtlesize', 'up', 'width', 'write', 'xcor', 'ycor',
)

__all__ = [
    'Screen', 'Turtle', 'RawTurtle', 'Pen', 'RawPen', 'TurtleScreen', 'Vec2D', 'Terminator',
    'TurtleGraphicsError', 'set_defaults', 'getpen', 'getturtle',
    *_SCREEN_FUNCTIONS,
    *_TURTLE_FUNCTIONS,
]

_DEFAULT_SIZE = (500, 500)
# The worker may run this far ahead of the animation on the page, see Screen._wait().
_ANIMATION_LEAD = 0.1
# Time per animation step on top of delay(). CPython's would be about 5 ms, but its animation felt
# too fast on the page: with 12.5 ms, speed(1) draws forward(100) in about 0.7 s.
_STEP_MS = 12.5
# Distance per animation step and speed unit; CPython's is 3. With 1.25, the 18 beads of the showcase's
# Perlenkette take about 4.4 s at the default speed.
_MOVE_STEP = 1.25
_SPEEDS = {'fastest': 0, 'fast': 10, 'normal': 6, 'slow': 3, 'slowest': 1}
_KEYSYMS = {
    'ArrowUp': 'Up', 'ArrowDown': 'Down', 'ArrowLeft': 'Left', 'ArrowRight': 'Right', ' ': 'space',
    'Enter': 'Return', 'Backspace': 'BackSpace', 'Shift': 'Shift_L', 'Control': 'Control_L', 'Alt': 'Alt_L',
}


def _circle_shape():
    return tuple(
        (round(10 * math.sin(math.radians(angle)), 2), round(10 * math.cos(math.radians(angle)), 2))
        for angle in range(0, 360, 18)
    )


# Shapes as in CPython: y points forward, x points to the turtle's right.
_SHAPES = {
    'arrow': ((-10, 0), (10, 0), (0, 10)),
    'turtle': (
        (0, 16), (-2, 14), (-1, 10), (-4, 7), (-7, 9), (-9, 8), (-6, 5), (-7, 1), (-5, -3), (-8, -6),
        (-6, -8), (-4, -5), (0, -7), (4, -5), (6, -8), (8, -6), (5, -3), (7, 1), (6, 5), (9, 8), (7, 9),
        (4, 7), (1, 10), (2, 14),
    ),
    'circle': _circle_shape(),
    'square': ((10, -10), (10, 10), (-10, 10), (-10, -10)),
    'triangle': ((10, -5.77), (0, 11.55), (-10, -5.77)),
    'classic': ((0, 0), (-5, -9), (0, -7), (5, -9)),
    'blank': (),
}


# MDI icon shapes, named like 'mdi-rocket-launch' or like the @mdi/js export 'mdiRocketLaunch'.
_MDI_DASHED = re.compile(r'mdi-([a-z0-9]+(?:-[a-z0-9]+)*)')
_MDI_CAMEL = re.compile(r'mdi[A-Z0-9][A-Za-z0-9]*')
# The direction a shape points as drawn unless shape() says otherwise, in degrees: the polygons point
# forward along y, as in CPython, and most icons point up.
_SHAPE_ROTATE = 90
# Icons are drawn in a 24 × 24 box; clicks within this radius hit the turtle.
_ICON_RADIUS = 12
_ICON_CENTER = [12, 12]


class TurtleGraphicsError(Exception):
    """Raised for invalid turtle arguments, as in CPython."""


class Terminator(Exception):
    """Raised by CPython when the window was closed; kept for compatibility."""


class Vec2D(tuple):
    """A 2D vector as returned by position(), compatible with CPython's Vec2D."""

    def __new__(cls, x, y):
        return tuple.__new__(cls, (x, y))

    def __add__(self, other):
        return Vec2D(self[0] + other[0], self[1] + other[1])

    def __sub__(self, other):
        return Vec2D(self[0] - other[0], self[1] - other[1])

    def __mul__(self, other):
        if isinstance(other, Vec2D):
            return self[0] * other[0] + self[1] * other[1]
        return Vec2D(self[0] * other, self[1] * other)

    def __rmul__(self, other):
        if isinstance(other, (int, float)):
            return Vec2D(self[0] * other, self[1] * other)
        return NotImplemented

    def __neg__(self):
        return Vec2D(-self[0], -self[1])

    def __abs__(self):
        return math.hypot(*self)

    def rotate(self, angle):
        cos, sin = math.cos(math.radians(angle)), math.sin(math.radians(angle))
        return Vec2D(self[0] * cos - self[1] * sin, self[0] * sin + self[1] * cos)

    def __getnewargs__(self):
        return (self[0], self[1])

    def __repr__(self):
        return '(%.2f,%.2f)' % self


def _polygon_path(polygon):
    """SVG path data of a shape polygon (y forward); SVG's y points down, so forward is up."""
    if not polygon:
        return ''
    return 'M ' + ' L '.join(f'{x:g} {-y:g}' for x, y in polygon) + ' Z'


def _speed_value(speed):
    if isinstance(speed, str):
        if speed not in _SPEEDS:
            raise TurtleGraphicsError(f'Unknown speed: {speed!r}')
        return _SPEEDS[speed]
    if 0 < speed < 1:
        # Unlike CPython, fractions slow the turtle down further: speed(0.5) takes twice as long as speed(1).
        return speed
    if 1 <= speed < 10.5:
        return int(round(speed))
    return 0


def _icon_file_names(name):
    """The file names an icon shape may have, e.g. ['rocket-launch'] for 'mdiRocketLaunch'; empty for others."""
    dashed = _MDI_DASHED.fullmatch(name)
    if dashed:
        return [dashed.group(1)]
    if not _MDI_CAMEL.fullmatch(name):
        return []
    # The rules remark-mdi uses to turn :mdi[...] names into @mdi/js exports, reversed. Exports drop the
    # dash before a digit, so 'mdiDiceD20' may be 'dice-d-20' or 'dice-d20': both are tried.
    words = re.sub(r'([a-z0-9])(?=[A-Z])', r'\1-', name[len('mdi'):])
    words = re.sub(r'([A-Z])(?=[A-Z])', r'\1-', words)
    split = re.sub(r'([a-zA-Z])(?=\d)', r'\1-', words).lower()
    return list(dict.fromkeys([split, words.lower()]))


def _icon_path(name, file_names):
    for file_name in file_names:
        try:
            path = _load_icon(file_name)
        except Exception as error:
            raise TurtleGraphicsError(str(error).removeprefix('Error: ')) from None
        # A missing icon arrives as JavaScript's null, which Pyodide does not convert to None.
        if isinstance(path, str):
            return path
    hint = '' if name.startswith('mdi-') else " Names with dashes such as 'mdi-dice-d20' are exact."
    raise TurtleGraphicsError(f'There is no icon named {name!r}, see https://pictogrammers.com/library/mdi/.{hint}')


def _font(font):
    defaults = ('Arial', 8, 'normal')
    family, size, style = tuple(font)[:3] + defaults[len(font):]
    css_style = ' '.join(part for part in str(style).split() if part in ('bold', 'italic'))
    # Tk font sizes are points; the page uses CSS pixels.
    return f'{css_style or "normal"} {round(size * 4 / 3)}px {family}'


class _Screen:
    """The single drawing area of the page, created with Screen()."""

    def __init__(self):
        self._channel = _create_channel()
        self._width, self._height = _DEFAULT_SIZE
        self._title = 'Python Turtle Graphics'
        self._epoch = 0
        self._reset_state()
        self._send({'type': 'reset'})
        self._send_screen()

    # --- Drawing area -------------------------------------------------------------------------

    def bgcolor(self, *args):
        if not args:
            return self._background
        self._background = self._color(args)
        self._background_css = self._css_color(self._background)
        self._send_screen()

    def screensize(self, canvwidth=None, canvheight=None, bg=None):
        """Sets the size of the drawing area in pixels; the origin stays in the center."""
        if canvwidth is None and canvheight is None and bg is None:
            return self._width, self._height
        if canvwidth is not None:
            self._width = self._dimension(canvwidth)
        if canvheight is not None:
            self._height = self._dimension(canvheight)
        if bg is not None:
            self.bgcolor(bg)
        self._send_screen()

    def setup(self, width=None, height=None, startx=None, starty=None):
        self.screensize(
            None if width is None else self._fraction(width, self._width),
            None if height is None else self._fraction(height, self._height),
        )

    def window_width(self):
        return self._width

    def window_height(self):
        return self._height

    def title(self, titlestring):
        self._title = str(titlestring)
        self._send_screen()

    def colormode(self, cmode=None):
        if cmode is None:
            return self._colormode
        if cmode not in (1.0, 255):
            raise TurtleGraphicsError('colormode must be 1.0 or 255.')
        self._colormode = 255 if cmode == 255 else 1.0

    def mode(self, mode=None):
        if mode is None:
            return 'standard'
        if mode != 'standard':
            raise TurtleGraphicsError(f'Only the mode "standard" is supported, not {mode!r}.')

    def register_shape(self, name, shape=None):
        if shape is None or isinstance(shape, str):
            raise TurtleGraphicsError('Image shapes are not supported. Register a polygon instead.')
        self._shapes[name] = tuple((float(x), float(y)) for x, y in shape)

    addshape = register_shape

    def getshapes(self):
        return sorted(self._shapes)

    def turtles(self):
        return list(self._turtles)

    # --- Animation ----------------------------------------------------------------------------

    def tracer(self, n=None, delay=None):
        """tracer(0) turns the animation off; update() then shows everything drawn since."""
        if n is None:
            return self._tracer
        self._tracer = int(n)
        if delay is not None:
            self.delay(delay)
        self._channel.set_auto_flush(self._tracer > 0)
        if self._tracer > 0:
            self.update()

    def delay(self, delay=None):
        if delay is None:
            return self._delay
        self._delay = max(0, int(delay))

    def update(self):
        self._channel.flush()

    # --- Clearing -----------------------------------------------------------------------------

    def clear(self):
        """Deletes all drawings, turtles and event handlers, as CPython's clearscreen()."""
        self._epoch += 1
        self._reset_state()
        Turtle._pen = None
        self._send({'type': 'reset'})
        self._send_screen()

    clearscreen = clear

    def reset(self):
        for turtle in self._turtles:
            turtle.reset()

    resetscreen = reset

    # --- Events -------------------------------------------------------------------------------

    def onclick(self, fun, btn=1, add=None):
        self._bind(self._click_handlers, btn, fun, add)

    onscreenclick = onclick

    def onkey(self, fun, key):
        """Calls fun() when the key is released, e.g. 'Up', 'space' or 'a'."""
        self._bind(self._key_release_handlers, _KEYSYMS.get(key, key), fun)

    onkeyrelease = onkey

    def onkeypress(self, fun, key=None):
        """Calls fun() when the key is pressed; without key, for every key."""
        self._bind(self._key_press_handlers, _KEYSYMS.get(key, key), fun)

    def listen(self, xdummy=None, ydummy=None):
        self._send({'type': 'focus'})

    def ontimer(self, fun, t=0):
        if not callable(fun):
            raise TurtleGraphicsError('ontimer() needs a function.')
        self._keep_running()
        self._next_timer_id += 1
        timer_id = self._next_timer_id
        self._timers[timer_id] = asyncio.get_event_loop().call_later(
            max(0, t) / 1000, self._run_timer, fun, self._epoch, timer_id
        )

    def mainloop(self):
        """Shows the drawing; event handlers keep running after the script, until Stop or bye()."""
        self.update()

    done = mainloop

    def exitonclick(self):
        self.onclick(lambda x, y: self.bye())
        self.mainloop()

    def bye(self):
        self._stopped = True
        for timer in self._timers.values():
            timer.cancel()
        self._timers = {}
        webio.stop()

    def textinput(self, title, prompt):
        return input(f'{title}: {prompt}')

    def numinput(self, title, prompt, default=None, minval=None, maxval=None):
        while True:
            answer = input(f'{title}: {prompt}')
            if answer == '' and default is not None:
                return default
            try:
                value = float(answer)
            except ValueError:
                print('Bitte eine Zahl eingeben.')
                continue
            if (minval is None or value >= minval) and (maxval is None or value <= maxval):
                return value
            print(f'Die Zahl muss zwischen {minval} und {maxval} liegen.')

    # --- Internals used by the turtles --------------------------------------------------------

    def _send(self, command):
        self._channel.push(json.dumps(command))

    def _send_animated(self, command):
        """Sends a command and waits so that the worker stays close to the animation on the page."""
        self._send(command)
        if command['duration'] > 0:
            self._wait(command['duration'] / 1000)

    def _wait(self, duration):
        """Sleeps once the script is more than _ANIMATION_LEAD seconds ahead of the page."""
        now = time.perf_counter()
        self._animation_end = max(self._animation_end, now) + duration
        ahead = self._animation_end - now - _ANIMATION_LEAD
        if ahead > 0:
            self._channel.flush()
            time.sleep(ahead)

    def _hop_ms(self):
        return self._delay + _STEP_MS

    def _is_animated(self, speed):
        return self._tracer > 0 and speed > 0

    def _add_turtle(self, turtle):
        self._turtles.append(turtle)
        self._next_turtle_id += 1
        return self._next_turtle_id

    def _color(self, args):
        """Normalizes color arguments like 'red', '#ff0000', (1, 0, 0) or 255, 0, 0."""
        color = args[0] if len(args) == 1 else tuple(args)
        if isinstance(color, str):
            return color
        if not isinstance(color, (tuple, list)) or len(color) != 3:
            raise TurtleGraphicsError(f'Bad color argument: {color!r}')
        limit = self._colormode
        if not all(isinstance(value, (int, float)) and 0 <= value <= limit for value in color):
            raise TurtleGraphicsError(f'Bad color sequence: {color!r} (colormode is {limit}).')
        return tuple(color)

    def _css_color(self, color):
        if not isinstance(color, tuple):
            # Tk accepts names like 'light blue'; CSS needs 'lightblue'. CSS values like 'rgb(…)' pass.
            return color if '(' in color or color.startswith('#') else color.replace(' ', '').lower()
        scale = 255 / self._colormode
        red, green, blue = (round(value * scale) for value in color)
        return f'rgb({red}, {green}, {blue})'

    def _measure_text(self, text, font):
        return self._channel.measure_text(text, font)

    def _reset_state(self):
        self._turtles = []
        self._next_turtle_id = 0
        self._next_item_id = 0
        self._shapes = dict(_SHAPES)
        # Transparent, so the page shows through the turtle window as in Brython.
        self._background = 'transparent'
        self._background_css = 'transparent'
        self._colormode = 1.0
        self._tracer = 1
        self._delay = 10
        self._animation_end = 0
        self._click_handlers = {}
        self._key_press_handlers = {}
        self._key_release_handlers = {}
        # Pending ontimer() callbacks by id, so that bye() can cancel them.
        self._timers = {}
        self._next_timer_id = 0
        self._timer_error = None
        self._stopped = False
        self._runs_after_script = getattr(self, '_runs_after_script', False)
        # Whether the turtle started webio.run() itself, rather than the program; kept by clear().
        self._owns_events = getattr(self, '_owns_events', False)
        self._channel.set_auto_flush(True)

    def _next_item(self):
        self._next_item_id += 1
        return self._next_item_id

    def _send_screen(self):
        self._send({
            'type': 'screen',
            'width': self._width,
            'height': self._height,
            'background': self._background_css,
            'title': self._title,
        })

    def _dimension(self, value):
        value = int(value)
        if not 1 <= value <= 4000:
            raise TurtleGraphicsError('The screen size must be between 1 and 4000 pixels.')
        return value

    def _fraction(self, value, current):
        # CPython interprets floats up to 1 as a fraction of the computer screen.
        return current if isinstance(value, float) and value <= 1 else value

    def _bind(self, handlers, key, fun, add=None):
        if fun is None:
            handlers.pop(key, None)
            return
        if not callable(fun):
            raise TurtleGraphicsError('An event handler must be a function.')
        handlers[key] = handlers.get(key, []) + [fun] if add else [fun]
        self._keep_running()

    def _keep_running(self):
        """Keeps receiving events after the script's top-level code, like Tk's mainloop()."""
        if self._runs_after_script:
            return
        if webio.has_run():
            raise TurtleGraphicsError('Register turtle events before calling webio.run().')
        self._runs_after_script = True
        # Registered now, so that a program's own await webio.run() receives the turtle's events too.
        webio.on_event(source=self._channel.events)(self._dispatch)
        webio.run_after_script(self._run_events)

    async def _run_events(self):
        # webio allows one run() per execution: if the program called it, the turtle's events were part of it.
        if webio.has_run():
            # Timers still pending when the program's own run() ended must not fire after the execution.
            self.bye()
        elif not self._stopped and (self._has_handlers() or self._timers):
            self._owns_events = True
            await webio.run()
        if self._timer_error is not None:
            raise self._timer_error

    def _dispatch(self, event):
        if event.type == 'click':
            self._dispatch_click(event.x, event.y, event.payload.get('button', 1))
        elif event.type == 'keypress':
            self._dispatch_key(self._key_press_handlers, event.payload['key'])
        elif event.type == 'keyrelease':
            self._dispatch_key(self._key_release_handlers, event.payload['key'])

    def _dispatch_click(self, x, y, button):
        for turtle in reversed(self._turtles):
            if turtle._handles_click(x, y, button):
                return
        for fun in self._click_handlers.get(button, []):
            fun(x, y)

    def _dispatch_key(self, handlers, key):
        keysym = _KEYSYMS.get(key, key)
        for fun in handlers.get(keysym, []) + handlers.get(None, []):
            fun()

    def _run_timer(self, fun, epoch, timer_id):
        # Timer ids restart with every run: a timer of an earlier run must not remove one of this run.
        if epoch != self._epoch:
            return
        self._timers.pop(timer_id, None)
        if self._stopped:
            return
        try:
            fun()
            self.update()
        except Exception as error:
            traceback.print_exc(file=sys.stderr)
            self._timer_error = error
            self.bye()
            return
        # Only a run the turtle started ends with its last timer; the program's own run goes on.
        if self._owns_events and not self._timers and not self._has_handlers():
            self.bye()

    def _has_handlers(self):
        return any(self._click_handlers.values()) or any(self._key_press_handlers.values()) or any(
            self._key_release_handlers.values()
        ) or any(turtle._click_handlers for turtle in self._turtles)


TurtleScreen = _Screen


def Screen():
    """Returns the single drawing area, creating it on first use."""
    if _Screen._instance is None:
        _Screen._instance = _Screen()
    return _Screen._instance


_Screen._instance = None


class Turtle:
    """A turtle that draws on the Screen(); several turtles may draw at the same time."""

    _pen = None

    def __init__(self, shape='classic', undobuffersize=None, visible=True):
        self.screen = Screen()
        self._fullcircle = 360.0
        self._click_handlers = {}
        self._stamps = []
        # Before registering, so that an unknown shape leaves no half-built turtle on the screen.
        self._set_shape(shape)
        self._register()
        self._visible = visible
        self._initialize_state()
        self._send_sprite()
        self._send_pose(0)

    # --- Movement -----------------------------------------------------------------------------

    def forward(self, distance):
        heading = math.radians(self._heading)
        self._goto(self._x + distance * math.cos(heading), self._y + distance * math.sin(heading))

    fd = forward

    def back(self, distance):
        self.forward(-distance)

    bk = backward = back

    def left(self, angle):
        self._rotate(angle * 360 / self._fullcircle)

    lt = left

    def right(self, angle):
        self._rotate(-angle * 360 / self._fullcircle)

    rt = right

    def goto(self, x, y=None):
        if y is None:
            x, y = x
        self._goto(float(x), float(y))

    setpos = setposition = goto

    def teleport(self, x=None, y=None, *, fill_gap=False):
        pendown, fill_points = self._pendown, self._fill_points
        self._pendown = False
        if not fill_gap:
            self._fill_points = None
        self._goto(self._x if x is None else float(x), self._y if y is None else float(y))
        self._pendown, self._fill_points = pendown, fill_points

    def setx(self, x):
        self._goto(float(x), self._y)

    def sety(self, y):
        self._goto(self._x, float(y))

    def setheading(self, to_angle):
        full = self._fullcircle
        angle = ((to_angle - self.heading()) + full / 2) % full - full / 2
        self.left(angle)

    seth = setheading

    def home(self):
        self.goto(0, 0)
        self.setheading(0)

    def circle(self, radius, extent=None, steps=None):
        """Draws a regular polygon approximating the circle, with the same steps as CPython."""
        degrees = 360 if extent is None else extent * 360 / self._fullcircle
        if steps is None:
            fraction = abs(degrees) / 360
            steps = 1 + int(min(11 + abs(radius) / 6, 59) * fraction)
        step_angle = degrees / steps
        half_angle = step_angle / 2
        length = 2 * radius * math.sin(math.radians(half_angle))
        if radius < 0:
            length, step_angle, half_angle = -length, -step_angle, -half_angle
        speed = self._speed
        self._rotate(half_angle, animated=False)
        for _ in range(steps):
            self.forward(length)
            self._speed = 0
            self._rotate(step_angle)
            self._speed = speed
        self._rotate(-half_angle, animated=False)

    def degrees(self, fullcircle=360.0):
        self._fullcircle = float(fullcircle)

    def radians(self):
        self.degrees(2 * math.pi)

    # --- State --------------------------------------------------------------------------------

    def position(self):
        return Vec2D(self._x, self._y)

    pos = position

    def xcor(self):
        return self._x

    def ycor(self):
        return self._y

    def heading(self):
        return (self._heading * self._fullcircle / 360) % self._fullcircle

    def towards(self, x, y=None):
        if y is None:
            x, y = x
        angle = math.degrees(math.atan2(y - self._y, x - self._x)) % 360
        return angle * self._fullcircle / 360

    def distance(self, x, y=None):
        if y is None:
            x, y = x
        return math.hypot(x - self._x, y - self._y)

    # --- Pen ----------------------------------------------------------------------------------

    def penup(self):
        self._pendown = False

    pu = up = penup

    def pendown(self):
        self._pendown = True

    pd = down = pendown

    def isdown(self):
        return self._pendown

    def pensize(self, width=None):
        if width is None:
            return self._pensize
        self._pensize = width

    width = pensize

    def speed(self, speed=None):
        if speed is None:
            return self._speed
        self._speed = _speed_value(speed)

    def pencolor(self, *args):
        if not args:
            return self._pencolor
        self._pencolor = self.screen._color(args)
        self._send_sprite()

    def fillcolor(self, *args):
        if not args:
            return self._fillcolor
        self._fillcolor = self.screen._color(args)
        self._send_sprite()

    def color(self, *args):
        if not args:
            return self._pencolor, self._fillcolor
        if len(args) == 2:
            self._pencolor, self._fillcolor = self.screen._color((args[0],)), self.screen._color((args[1],))
        else:
            self._pencolor = self._fillcolor = self.screen._color(args)
        self._send_sprite()

    # --- Drawing ------------------------------------------------------------------------------

    def begin_fill(self):
        self._fill_id = self.screen._next_item()
        self._fill_points = [[self._x, self._y]]
        self.screen._send({'type': 'beginFill', 'turtle': self._id, 'fill': self._fill_id})

    def end_fill(self):
        if self._fill_points is None:
            return
        if len(self._fill_points) > 2:
            self.screen._send({
                'type': 'fill',
                'fill': self._fill_id,
                'points': self._fill_points,
                'color': self._css(self._fillcolor),
            })
        self._fill_points = None

    def filling(self):
        return self._fill_points is not None

    def dot(self, size=None, *color):
        if size is not None and not isinstance(size, (int, float)):
            color, size = (size,) + color, None
        size = max(self._pensize + 4, 2 * self._pensize) if size is None else max(0, size)
        css = self._css(self.screen._color(color) if color else self._pencolor)
        self.screen._send({'type': 'dot', 'turtle': self._id, 'x': self._x, 'y': self._y, 'size': size,
                           'color': css})

    def write(self, arg, move=False, align='left', font=('Arial', 8, 'normal')):
        if align not in ('left', 'center', 'right'):
            raise TurtleGraphicsError(f'Unknown alignment: {align!r}')
        text, css_font = str(arg), _font(font)
        self.screen._send({'type': 'text', 'turtle': self._id, 'x': self._x, 'y': self._y, 'text': text,
                           'align': align, 'font': css_font, 'color': self._css(self._pencolor)})
        if move:
            width = self.screen._measure_text(text, css_font)
            offset = {'left': width, 'center': width / 2, 'right': 0}[align]
            pendown = self._pendown
            self._pendown = False
            self._goto(self._x + offset, self._y)
            self._pendown = pendown

    def stamp(self):
        stamp_id = self.screen._next_item()
        self.screen._send({
            'type': 'stamp',
            'turtle': self._id,
            'stamp': stamp_id,
            'shape': self._shape_command(),
            'x': self._x,
            'y': self._y,
            'heading': self._heading,
            **self._shape_style(),
        })
        self._stamps.append(stamp_id)
        return stamp_id

    def clearstamp(self, stampid):
        if stampid in self._stamps:
            self._stamps.remove(stampid)
            self.screen._send({'type': 'clearStamp', 'stamp': stampid})

    def clearstamps(self, n=None):
        stamps = self._stamps if n is None else self._stamps[:n] if n >= 0 else self._stamps[n:]
        for stamp_id in list(stamps):
            self.clearstamp(stamp_id)

    def clear(self):
        """Deletes this turtle's drawings; the turtle keeps its position and settings."""
        self._stamps = []
        self._fill_points = None
        self.screen._send({'type': 'clear', 'turtle': self._id})

    def reset(self):
        self.clear()
        self._initialize_state()
        self._send_sprite()
        self._send_pose(0)

    # --- Appearance ---------------------------------------------------------------------------

    def hideturtle(self):
        self._visible = False
        self._send_sprite()

    ht = hideturtle

    def showturtle(self):
        self._visible = True
        self._send_sprite()

    st = showturtle

    def isvisible(self):
        return self._visible

    def shape(self, name=None, rotate=None):
        """Sets a registered shape or an MDI icon; rotate is the direction it points as drawn (default up)."""
        if name is None:
            return self._shape
        self._set_shape(name, rotate)
        self._send_sprite()

    def shapesize(self, stretch_wid=None, stretch_len=None, outline=None):
        if stretch_wid is None and stretch_len is None and outline is None:
            return self._stretch[0], self._stretch[1], self._outline
        if stretch_wid is not None:
            self._stretch = (stretch_wid, stretch_wid if stretch_len is None else stretch_len)
        elif stretch_len is not None:
            self._stretch = (self._stretch[0], stretch_len)
        if outline is not None:
            self._outline = outline
        self._resized = True
        self._send_sprite()

    turtlesize = shapesize

    # --- Others -------------------------------------------------------------------------------

    def onclick(self, fun, btn=1, add=None):
        """Calls fun(x, y) when the turtle is clicked."""
        self.screen._bind(self._click_handlers, btn, fun, add)

    def clone(self):
        twin = Turtle(shape=self._shape, visible=False)
        for name in ('_pendown', '_pensize', '_pencolor', '_fillcolor', '_speed', '_stretch', '_outline',
                     '_resized', '_fullcircle', '_icon', '_shape_rotate'):
            setattr(twin, name, getattr(self, name))
        twin._x, twin._y, twin._heading = self._x, self._y, self._heading
        twin._visible = self._visible
        twin._send_sprite()
        twin._send_pose(0)
        return twin

    def getscreen(self):
        return self.screen

    def getturtle(self):
        return self

    getpen = getturtle

    def __repr__(self):
        return f'<turtle.Turtle {self._id}>'

    # --- Internals ----------------------------------------------------------------------------

    def _register(self):
        self._epoch = self.screen._epoch
        self._id = self.screen._add_turtle(self)

    def _initialize_state(self):
        self._x = self._y = 0.0
        self._heading = 0.0
        self._pendown = True
        self._pensize = 1
        self._pencolor = 'black'
        self._fillcolor = 'black'
        self._speed = 3
        self._stretch = (1, 1)
        self._outline = 1
        self._resized = False
        self._fill_points = None
        self._fill_id = None

    def _goto(self, x, y):
        self._ensure_on_screen()
        distance = math.hypot(x - self._x, y - self._y)
        duration = 0
        if self.screen._is_animated(self._speed):
            hops = 1 + int(distance / (_MOVE_STEP * 1.1 ** self._speed * self._speed))
            duration = hops * self.screen._hop_ms()
        command = {'type': 'move', 'turtle': self._id, 'x': x, 'y': y, 'duration': duration}
        if self._pendown:
            command['line'] = {'color': self._css(self._pencolor), 'width': self._pensize}
        self._x, self._y = x, y
        if self._fill_points is not None:
            self._fill_points.append([x, y])
        self.screen._send_animated(command)

    def _rotate(self, degrees, animated=True):
        self._ensure_on_screen()
        self._heading = (self._heading + degrees) % 360
        duration = 0
        if animated and self._visible and self.screen._is_animated(self._speed):
            # CPython turns 3 degrees per step and speed unit; twice that keeps turns from dragging on the page.
            steps = 1 + int(abs(degrees) / (6 * self._speed))
            duration = steps * self.screen._hop_ms()
        self.screen._send_animated(
            {'type': 'turn', 'turtle': self._id, 'heading': self._heading, 'delta': degrees, 'duration': duration}
        )

    def _send_pose(self, duration):
        self.screen._send({'type': 'move', 'turtle': self._id, 'x': self._x, 'y': self._y, 'duration': duration})
        self.screen._send(
            {'type': 'turn', 'turtle': self._id, 'heading': self._heading, 'delta': 0, 'duration': duration}
        )

    def _send_sprite(self):
        self._ensure_on_screen()
        self.screen._send({
            'type': 'sprite',
            'turtle': self._id,
            'visible': self._visible,
            'shape': self._shape_command(),
            **self._shape_style(),
        })

    def _set_shape(self, name, rotate=None):
        """rotate is an angle like those of setheading(); None keeps the shape pointing up."""
        if name in self.screen._shapes:
            icon = None
        else:
            file_names = _icon_file_names(name)
            if not file_names:
                raise TurtleGraphicsError(f'There is no shape named {name!r}.')
            icon = _icon_path(name, file_names)
        self._shape, self._icon = name, icon
        self._shape_rotate = _SHAPE_ROTATE if rotate is None else rotate * 360 / self._fullcircle

    def _shape_command(self):
        """The shape as the page draws it: an icon or a registered polygon, both as SVG path data."""
        shape = {
            'rotate': self._shape_rotate,
            'stretch': list(self._stretch) if self._resized else [1, 1],
        }
        if self._icon:
            return {**shape, 'path': self._icon, 'center': _ICON_CENTER, 'fillRule': 'nonzero'}
        polygon = self.screen._shapes[self._shape]
        return {**shape, 'path': _polygon_path(polygon), 'center': [0, 0], 'fillRule': 'evenodd'}

    def _shape_style(self):
        return {
            'fill': self._css(self._fillcolor),
            'outline': self._css(self._pencolor),
            # Icons have no outline, which would blur their details.
            'width': 0 if self._icon else self._outline,
        }

    def _ensure_on_screen(self):
        """Adds the turtle again after clearscreen() removed all turtles."""
        if self._epoch == self.screen._epoch:
            return
        self._register()
        self._send_sprite()
        self._send_pose(0)

    def _handles_click(self, x, y, button):
        handlers = self._click_handlers.get(button)
        if not handlers or not self._visible:
            return False
        size = _ICON_RADIUS if self._icon else 10
        radius = size * max(self._stretch) if self._resized else size
        if math.hypot(x - self._x, y - self._y) > radius:
            return False
        for fun in handlers:
            fun(x, y)
        return True

    def _css(self, color):
        return self.screen._css_color(color)


RawTurtle = RawPen = Pen = Turtle


def getturtle():
    """Returns the anonymous turtle used by the module functions, creating it on first use."""
    if Turtle._pen is None:
        Turtle._pen = Turtle()
    return Turtle._pen


getpen = getturtle


def set_defaults(canvwidth=None, canvheight=None, **_):
    """Brython compatibility: sets the size of the drawing area."""
    Screen().screensize(canvwidth, canvheight)


def _screen_function(name):
    def function(*args, **kwargs):
        return getattr(Screen(), name)(*args, **kwargs)

    function.__name__ = name
    function.__doc__ = getattr(_Screen, name).__doc__
    return function


def _turtle_function(name):
    def function(*args, **kwargs):
        return getattr(getturtle(), name)(*args, **kwargs)

    function.__name__ = name
    function.__doc__ = getattr(Turtle, name).__doc__
    return function


for _name in _SCREEN_FUNCTIONS:
    globals()[_name] = _screen_function(_name)

for _name in _TURTLE_FUNCTIONS:
    globals()[_name] = _turtle_function(_name)

del _name
