"""Every step from open data to public/data, in order. Run from the project folder: mise run bake."""

import runpy

import get

get.basics()
for step in ("route", "line"):
    runpy.run_module(step, run_name="__main__")
get.photos()
for step in ("fit", "smooth", "cover", "houses", "bake", "measure"):
    print("==", step, flush=True)
    runpy.run_module(step, run_name="__main__")
