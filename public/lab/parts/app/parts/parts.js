// Saved example runs: made by NSKO, built sealed with text-to-cad 0.11.30 (build123d + OpenCASCADE).
// Do not edit by hand: regenerate with lab/parts/sandbox (see ../../README.md).
window.NSKO_PARTS = [
 {
  "id": "pipe_bracket",
  "title": "Pipe bracket",
  "prompt": "A wall bracket for a 32 mm pipe, with two screw holes.",
  "valid": true,
  "solids": 1,
  "faces": 30,
  "size_mm": [
   74.0,
   22.0,
   31.3
  ],
  "volume_mm3": 12900.2,
  "stl": "parts/pipe_bracket.stl",
  "stl_bytes": 44884,
  "build_seconds": 9.21,
  "script": "# Prompt: A wall bracket for a 32 mm pipe, with two screw holes.\n# Saved example run: in the full product an AI writes this script from the prompt;\n# here it was written in advance so the demo needs no paid AI key.\nfrom __future__ import annotations\n\nimport build123d as bd\nfrom cad import glb, stl\n\nPIPE_D = 32.0          # pipe outside diameter, mm\nCLEAR = 0.4            # print clearance on the diameter\nWALL = 4.0             # clip ring wall\nWIDTH = 22.0           # along the pipe\nBASE_L, BASE_T = 74.0, 5.0\nSCREW_D, HEAD_D = 4.5, 9.0   # 4 mm wood screw, countersunk\nOPEN_DEG = 110.0       # snap-on opening at the top\n\n\ndef build():\n    r_in = (PIPE_D + CLEAR) / 2\n    r_out = r_in + WALL\n    cz = BASE_T + r_in - 1.0                     # ring centre height (ring sits into the base)\n    ring = bd.Pos(0, 0, cz) * bd.Rot(90, 0, 0) * (bd.Cylinder(r_out, WIDTH) - bd.Cylinder(r_in, WIDTH + 2))\n    # cut the snap-on mouth: a wedge over the top\n    half = OPEN_DEG / 2\n    from math import radians, sin, cos\n    far = r_out * 2.2\n    wedge_pts = [(0, 0), (far * sin(radians(half)), far * cos(radians(half))),\n                 (-far * sin(radians(half)), far * cos(radians(half)))]\n    wedge = bd.Pos(0, WIDTH, cz) * bd.Rot(90, 0, 0) * bd.extrude(bd.Polygon(*wedge_pts, align=None), WIDTH * 2)\n    ring = ring - wedge\n    base = bd.Pos(0, 0, BASE_T / 2) * bd.Box(BASE_L, WIDTH, BASE_T)\n    web = bd.Pos(0, 0, (BASE_T + cz) / 2) * bd.Box(r_out * 1.5, WIDTH, cz - BASE_T)\n    body = base + web + ring\n    body = body - bd.Pos(0, 0, cz) * bd.Rot(90, 0, 0) * bd.Cylinder(r_in, WIDTH + 2)\n    # rounded mouth lips and softened outer edges\n    body = bd.fillet(body.edges().filter_by(bd.Axis.Y), radius=1.2)   # a failure stops the build, it is not hidden\n    for x in (-BASE_L / 2 + 9, BASE_L / 2 - 9):\n        body = body - bd.Pos(x, 0, 0) * bd.Cylinder(SCREW_D / 2, BASE_T * 3)\n        body = body - bd.Pos(x, 0, BASE_T) * bd.Cone(SCREW_D / 2, HEAD_D / 2, (HEAD_D - SCREW_D) / 2,\n                                                  align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MAX))\n    return body\n\n\n@stl(out=\"../out/pipe_bracket.stl\")\n@glb(out=\"../out/pipe_bracket.glb\")\ndef pipe_bracket():\n    part = build()\n    part.label = \"pipe_bracket\"\n    part.color = bd.Color(\"#E9EAEC\")\n    return part\n\n\nif __name__ == \"__main__\":\n    pipe_bracket()\n"
 },
 {
  "id": "spur_gear",
  "title": "20-tooth gear",
  "prompt": "A 20-tooth gear, module 1.5, 8 mm thick, 6 mm bore with a flat.",
  "valid": true,
  "solids": 1,
  "faces": 790,
  "size_mm": [
   33.0,
   33.0,
   12.0
  ],
  "volume_mm3": 5807.8,
  "stl": "parts/spur_gear.stl",
  "stl_bytes": 179284,
  "build_seconds": 20.12,
  "script": "# Prompt: A 20-tooth gear, module 1.5, 8 mm thick, 6 mm bore with a flat.\n# Saved example run: in the full product an AI writes this script from the prompt;\n# here it was written in advance so the demo needs no paid AI key.\nfrom __future__ import annotations\n\nfrom math import cos, sin, tan, pi, sqrt, atan2, radians\n\nimport build123d as bd\nfrom cad import glb, stl\n\nZ, M = 20, 1.5                # teeth, module (mm)\nPA = radians(20.0)            # pressure angle\nTHICK = 8.0\nBORE, FLAT = 6.0, 5.4         # D-shaft: 6 mm with a flat at 5.4 mm\nHUB_D, HUB_H = 14.0, 4.0\n\n\ndef involute_tooth_outline():\n    \"\"\"Closed outline of the whole gear: true involute flanks, a radial run from the base circle down to the root,\n    and a root arc between teeth.\"\"\"\n    rp = M * Z / 2            # pitch radius 15.0\n    rb = rp * cos(PA)         # base radius\n    ra = rp + M               # tip radius (addendum 1 m)\n    rf = rp - 1.25 * M        # root radius (dedendum 1.25 m)\n    inv = lambda r: (lambda a: a - atan2(a, 1))(sqrt(max((r / rb) ** 2 - 1, 0.0)))\n    half_b = pi / (2 * Z) + (tan(PA) - PA)   # half tooth angle at the base circle\n    r0 = max(rb, rf)\n    flank = [(r, half_b - inv(r)) for r in [r0 + (ra - r0) * (i / 15) ** 1.4 for i in range(16)]]\n    pitch = 2 * pi / Z\n    pts = []\n    for k in range(Z):\n        c = pitch * k\n        if rf < rb:\n            pts.append((rf * cos(c - half_b), rf * sin(c - half_b)))\n        pts += [(r * cos(c - t), r * sin(c - t)) for r, t in flank]\n        pts += [(r * cos(c + t), r * sin(c + t)) for r, t in reversed(flank)]\n        if rf < rb:\n            pts.append((rf * cos(c + half_b), rf * sin(c + half_b)))\n        a0, a1 = c + half_b, c + pitch - half_b\n        pts += [(rf * cos(a0 + (a1 - a0) * j / 6), rf * sin(a0 + (a1 - a0) * j / 6)) for j in range(1, 6)]\n    return pts\n\n\ndef build():\n    gear = bd.extrude(bd.Polygon(*involute_tooth_outline(), align=None), THICK)\n    gear = gear + bd.Pos(0, 0, THICK) * bd.Cylinder(HUB_D / 2, HUB_H, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))\n    # D-bore: the box (width BORE, centre x = FLAT - BORE) keeps x from -BORE/2 to FLAT - BORE/2,\n    # so the bore measures exactly FLAT (5.4 mm) across the flat\n    d_shaft = bd.Cylinder(BORE / 2, 60) & bd.Pos(-(BORE - FLAT), 0, 0) * bd.Box(BORE, BORE, 60)\n    gear = gear - d_shaft\n    # break the bore and hub edges (all circular edges); a failure here stops the build, it is not hidden\n    gear = bd.chamfer(gear.edges().filter_by(bd.GeomType.CIRCLE), length=0.4)\n    return gear\n\n\n@stl(out=\"../out/spur_gear.stl\")\n@glb(out=\"../out/spur_gear.glb\")\ndef spur_gear():\n    part = build()\n    part.label = \"spur_gear\"\n    part.color = bd.Color(\"#E9EAEC\")\n    return part\n\n\nif __name__ == \"__main__\":\n    spur_gear()\n"
 },
 {
  "id": "phone_stand",
  "title": "Phone stand",
  "prompt": "A desk phone stand at 65 degrees, with a slot for the charging cable.",
  "valid": true,
  "solids": 1,
  "faces": 50,
  "size_mm": [
   95.1,
   76.0,
   87.6
  ],
  "volume_mm3": 84729.8,
  "stl": "parts/phone_stand.stl",
  "stl_bytes": 90884,
  "build_seconds": 13.13,
  "script": "# Prompt: A desk phone stand at 65 degrees, with a slot for the charging cable.\n# Saved example run: in the full product an AI writes this script from the prompt;\n# here it was written in advance so the demo needs no paid AI key.\nfrom __future__ import annotations\n\nfrom math import cos, sin, tan, radians\n\nimport build123d as bd\nfrom cad import glb, stl\n\nANGLE = 65.0          # back rest from the desk\nWIDTH = 76.0\nT = 4.0               # wall\nFOOT = 96.0           # depth on the desk\nBACK = 100.0          # back rest length\nLIP_H, LEDGE = 15.0, 14.0   # front lip height, ledge depth (fits a phone in a case)\nSLOT_W = 12.0         # charging cable slot\nR_OUT, R_IN = 2.0, 1.5      # profile corner radii: outside corners, inside of the frame\nR_SLOT = 0.8          # cable slot edges\n\n\ndef build():\n    a = radians(ANGLE)\n    x0 = LEDGE + T                                   # where the back rest's front face meets the desk line\n    top = (x0 + BACK * cos(a), BACK * sin(a))\n    # side profile as ONE clean outline (drawn in XZ, extruded across Y): front lip, ledge, back rest, rear strut, base.\n    # The ledge top meets the back rest's front face exactly, so there is no sliver or notch.\n    outline = bd.Polygon((0, 0), (FOOT, 0), top, (x0 + T / tan(a), T), (T, T), (T, LIP_H), (0, LIP_H), align=None)\n    # the open frame: the triangle (base, back rest, rear strut) inset by the wall thickness\n    hole = bd.offset(bd.Polygon((x0, 0), (FOOT, 0), top, align=None), amount=-T, kind=bd.Kind.INTERSECTION)\n    # round every corner of the profile in 2D before extruding, so every long edge comes out soft\n    outer = bd.fillet(outline.vertices(), radius=R_OUT)\n    inner = bd.fillet(hole.vertices(), radius=R_IN)\n    profile = outer - inner\n    body = bd.Rot(90, 0, 0) * bd.extrude(profile, WIDTH / 2, both=True)\n    # cable slot: an open notch down through the lip and the flat of the ledge (it stops 1.6 mm short of the\n    # ledge-to-back-rest rounding), with every cut edge rounded too\n    back = x0 - 1.0\n    slot = bd.Pos((back - 1.0) / 2, 0, LIP_H / 2) * bd.Box(back + 1.0, SLOT_W, LIP_H * 3)\n    body = body - slot\n    on_slot = lambda e: all(abs(abs(v.Y) - SLOT_W / 2) < 1e-3 for v in e.vertices()) or \\\n        all(abs(v.X - back) < 1e-3 for v in e.vertices())\n    body = bd.fillet([e for e in body.edges() if on_slot(e)], radius=R_SLOT)\n    return body\n\n\n@stl(out=\"../out/phone_stand.stl\")\n@glb(out=\"../out/phone_stand.glb\")\ndef phone_stand():\n    part = build()\n    part.label = \"phone_stand\"\n    part.color = bd.Color(\"#E9EAEC\")\n    return part\n\n\nif __name__ == \"__main__\":\n    phone_stand()\n"
 },
 {
  "id": "cable_organiser",
  "title": "Cable organiser",
  "prompt": "A screw-on cable organiser that holds three 6 mm cables.",
  "valid": true,
  "solids": 1,
  "faces": 50,
  "size_mm": [
   57.0,
   16.0,
   11.0
  ],
  "volume_mm3": 7304.9,
  "stl": "parts/cable_organiser.stl",
  "stl_bytes": 50284,
  "build_seconds": 43.97,
  "script": "# Prompt: A screw-on cable organiser that holds three 6 mm cables.\n# Saved example run: in the full product an AI writes this script from the prompt;\n# here it was written in advance so the demo needs no paid AI key.\nfrom __future__ import annotations\n\nimport build123d as bd\nfrom cad import glb, stl\n\nN, CABLE_D = 3, 6.0\nPITCH = 13.0\nL, W, H = N * PITCH + 18.0, 16.0, 11.0\nMOUTH = 4.6           # the cable presses in through a narrower mouth\nSCREW_D, HEAD_D = 3.6, 7.2\n\n\ndef build():\n    body = bd.Pos(0, 0, H / 2) * bd.Box(L, W, H)\n    body = bd.fillet(body.edges().filter_by(bd.Axis.Z), radius=3.0)   # rounded ends; a failure stops the build\n    x0 = -(N - 1) * PITCH / 2\n    for i in range(N):\n        x = x0 + i * PITCH\n        hole = bd.Pos(x, 0, H - CABLE_D / 2 - 1.6) * bd.Rot(90, 0, 0) * bd.Cylinder(CABLE_D / 2 + 0.15, W + 2)\n        mouth = bd.Pos(x, 0, H) * bd.Box(MOUTH, W + 2, CABLE_D)\n        body = body - hole - mouth\n    for x in (-L / 2 + 5.5, L / 2 - 5.5):\n        body = body - bd.Pos(x, 0, 0) * bd.Cylinder(SCREW_D / 2, H * 3)\n        body = body - bd.Pos(x, 0, H) * bd.Cylinder(HEAD_D / 2, H - 3.0, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MAX))\n    body = bd.chamfer(body.edges().group_by(bd.Axis.Z)[-1], length=0.6)   # break the top edges; not hidden if it fails\n    return body\n\n\n@stl(out=\"../out/cable_organiser.stl\")\n@glb(out=\"../out/cable_organiser.glb\")\ndef cable_organiser():\n    part = build()\n    part.label = \"cable_organiser\"\n    part.color = bd.Color(\"#E9EAEC\")\n    return part\n\n\nif __name__ == \"__main__\":\n    cable_organiser()\n"
 }
];
