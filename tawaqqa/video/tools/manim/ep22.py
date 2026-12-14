"""Ep22 geometry clips (Manim Community, no LaTeX). Labels are added in Remotion (Arabic).

  /opt/manimenv/bin/manim -qh --fps 30 -t --format mov tools/manim/ep22.py Curves
  /opt/manimenv/bin/manim -qh --fps 30 -t --format mov tools/manim/ep22.py ClockArc

Curves: an ILLUSTRATION of the idea (shown on screen as «توضيح»), not the 1924 data.
"""
from manim import *

config.pixel_width = 1080
config.pixel_height = 1080
config.frame_width = 8
config.frame_height = 8

GOLD = "#FFC531"
RED = "#E5262B"
INK = "#F1F3F8"


class Curves(Scene):
    def construct(self):
        ax = Axes(x_range=[0, 8, 1], y_range=[0, 1, 0.25], x_length=6.4, y_length=4.6,
                  axis_config={"color": INK, "stroke_width": 4, "include_ticks": False, "tip_width": 0.2, "tip_height": 0.2})
        ax.move_to(ORIGIN)
        awake = ax.plot(lambda x: 0.12 + 0.88 * np.exp(-x / 1.6), x_range=[0, 8], color=RED, stroke_width=12)
        sleep = ax.plot(lambda x: 0.55 + 0.45 * np.exp(-x / 1.1), x_range=[0, 8], color=GOLD, stroke_width=12)
        self.play(Create(ax), run_time=0.6)
        self.play(Create(sleep), Create(awake), run_time=2.2, rate_func=smooth)
        gap = DashedLine(ax.c2p(7.5, 0.12 + 0.88 * np.exp(-7.5 / 1.6)), ax.c2p(7.5, 0.55 + 0.45 * np.exp(-7.5 / 1.1)), color=INK, stroke_width=6)
        self.play(Create(gap), run_time=0.5)
        self.wait(4)


class ClockArc(Scene):
    def construct(self):
        face = Circle(radius=3.2, color=INK, stroke_width=14)
        ticks = VGroup(*[Line(UP * 2.85, UP * 3.1, stroke_width=8 if i % 3 == 0 else 4, color=INK).rotate(-i * TAU / 12, about_point=ORIGIN) for i in range(12)])
        # 2:07 → 2:27: the minute hand sweeps 20 minutes, the arc fills behind it
        start = 7 / 60 * TAU
        t = ValueTracker(0)
        arc = always_redraw(lambda: Arc(radius=2.55, start_angle=PI / 2 - start, angle=-t.get_value() / 60 * TAU, color=GOLD, stroke_width=46))
        hour = Line(ORIGIN, 1.6 * np.array([np.sin(TAU * (2 + 7 / 60) / 12), np.cos(TAU * (2 + 7 / 60) / 12), 0]), stroke_width=16, color=INK)
        minute = always_redraw(lambda: Line(ORIGIN, 2.6 * np.array([np.sin(start + t.get_value() / 60 * TAU), np.cos(start + t.get_value() / 60 * TAU), 0]), stroke_width=12, color=GOLD))
        dot = Dot(radius=0.16, color=INK)
        self.add(face, ticks, arc, hour, minute, dot)
        self.wait(0.3)
        self.play(t.animate.set_value(20), run_time=2.6, rate_func=smooth)
        self.wait(4)
