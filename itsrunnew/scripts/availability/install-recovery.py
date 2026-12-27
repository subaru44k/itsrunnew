"""Install a per-login worker from a clean, reviewed master checkout on macOS."""
from pathlib import Path
import os
import plistlib
import shutil
import subprocess

if __name__ == '__main__':
    home = Path.home()
    root = Path(__file__).resolve().parents[3]
    def git(*args):
        return subprocess.check_output(['git', *args], cwd=root, text=True).strip()
    if (git('rev-parse', 'HEAD') != git('rev-parse', 'origin/master')
            or git('status', '--porcelain', '--untracked-files=no')):
        raise SystemExit('Install from a clean checkout of origin/master')
    label = 'info.itsrun.availability-recovery'
    domain = f'gui/{os.getuid()}'
    path = home / 'Library/LaunchAgents' / (label + '.plist')
    directory = home / '.local/share/itsrun/recovery'
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    for executable in ('node', 'codex', 'gh'):
        if not shutil.which(executable):
            raise SystemExit(f'Missing {executable}')
    worker = directory / git('rev-parse', 'HEAD')
    worker.mkdir(exist_ok=True)
    for name in ['recovery.mjs', 'published-range.mjs', 'publication.mjs', 'freshness.mjs']:
        shutil.copyfile(Path(__file__).with_name(name), worker / name)
    env_path = f"{Path(shutil.which('node')).parent}:{home}/.local/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
    config = dict(Label=label, ProgramArguments=[shutil.which('node'), str(worker/'recovery.mjs')],
                  WorkingDirectory=str(root), EnvironmentVariables=dict(PATH=env_path),
                  RunAtLoad=True, StartInterval=300, ProcessType='Background',
                  StandardErrorPath=str(directory/'errors.log'))
    if path.exists():
        previous = plistlib.loads(path.read_bytes())
        if previous.get('Label') != label or not previous['ProgramArguments'][1].startswith(str(directory)+'/'):
            raise SystemExit('Unexpected existing agent')
        if subprocess.run(['launchctl','print',domain+'/'+label],capture_output=True).returncode == 0:
            raise SystemExit('Unload previous worker after checking that no investigation is running')
    path.write_bytes(plistlib.dumps(config))
    subprocess.run(['launchctl','bootstrap',domain,str(path)],check=True)
