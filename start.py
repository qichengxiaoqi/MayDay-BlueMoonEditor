"""Launch from any working directory using the current Python environment."""
import os
import subprocess
import sys
from pathlib import Path

if __name__ == "__main__":
    engine = Path(__file__).resolve().parent / "舞台引擎"
    if os.name != "nt":
        raise SystemExit("此版启动器和视频导出目前只支持 Windows。")
    child = subprocess.run([sys.executable, "-B", str(engine / "desk.py"), *sys.argv[1:]],
                           cwd=engine, env={**os.environ, "PYTHONUTF8": "1", "PYTHONDONTWRITEBYTECODE": "1"})
    sys.exit(child.returncode)
