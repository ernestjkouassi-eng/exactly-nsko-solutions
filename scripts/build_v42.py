#!/usr/bin/env python3
"""Retired: v4.2 was replaced by v5, the warehouse walk (26 Dec 2026). Running this now builds v5,
so nobody brings the old home page back by accident. The v4.2 template is still in git history (site-src/index.tpl.html)."""
import pathlib, runpy
runpy.run_path(str(pathlib.Path(__file__).resolve().parent / 'build_v5.py'), run_name='__main__')
