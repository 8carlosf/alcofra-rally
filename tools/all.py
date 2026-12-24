"""Every step from open data to public/data, in order. Run from the project folder: mise run bake."""

import subprocess, sys

import get

get.basics()
for step in ("survey", "roads", "cover", "houses", "bake", "measure"):
    print("==", step, flush=True)
    subprocess.run([sys.executable, f"tools/{step}.py"], check=True)
