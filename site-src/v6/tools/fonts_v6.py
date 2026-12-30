#!/usr/bin/env python3
"""NSKO v6 fonts: subset the OFL Google Fonts files to Latin and write self-hosted WOFF2 into public/fonts/v6/.

Source files (SIL Open Font Licence 1.1) are downloaded by hand from github.com/google/fonts (branch main,
30 Dec 2026) into a scratch folder, then:  python3 site-src/v6/tools/fonts_v6.py <download folder>
Licences: public/fonts/v6/*-OFL.txt and docs/LICENSES-v6.md.
"""
import os, shutil, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/fonts/v6')) + '/'
UNI = ('U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2013-2014,U+2018-201A,U+201C-201E,'
       'U+2022,U+2026,U+2032-2033,U+20AC,U+2122,U+2212')

FONTS = [  # (source file, output name, instancer axes or None, OFL file, family folder)
    ('anton__Anton-Regular.ttf', 'Anton-Regular', None, 'anton__OFL.txt'),
    ('archivo__Archivo[wdth,wght].ttf', 'Archivo-Condensed-VF', {'wdth': 62, 'wght': (500, 900)}, 'archivo__OFL.txt'),
    # UnifrakturCook has a Reserved Font Name, so it is served exactly as published (no subsetting, no conversion)
    ('unifrakturcook__UnifrakturCook-Bold.ttf', 'UnifrakturCook-Bold', 'copy', 'unifrakturcook__OFL.txt'),
    ('bigshouldersstencil__BigShouldersStencil[opsz,wght].ttf', 'BigShouldersStencil-800', {'opsz': 72, 'wght': 800},
     'bigshouldersstencil__OFL.txt'),
]


def build(src_dir):
    os.makedirs(OUT, exist_ok=True)
    for src, name, axes, lic in FONTS:
        if axes == 'copy':
            shutil.copy(os.path.join(src_dir, src), OUT + name + '.ttf')
            shutil.copy(os.path.join(src_dir, lic), OUT + name.split('-')[0] + '-OFL.txt')
            print(name, os.path.getsize(OUT + name + '.ttf'), '(unchanged original)')
            continue
        f = TTFont(os.path.join(src_dir, src))
        if axes:
            f = instancer.instantiateVariableFont(f, axes)
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['kern', 'liga', 'calt', 'case', 'tnum', 'lnum']
        opts.name_IDs = ['*']
        opts.notdef_outline = True
        opts.hinting = False
        s = subset.Subsetter(opts)
        s.populate(unicodes=subset.parse_unicodes(UNI))
        s.subset(f)
        p = OUT + name + '.woff2'
        f.flavor = 'woff2'
        f.save(p)
        shutil.copy(os.path.join(src_dir, lic), OUT + name.split('-')[0] + '-OFL.txt')
        print(name, os.path.getsize(p))


if __name__ == '__main__':
    build(sys.argv[1])
