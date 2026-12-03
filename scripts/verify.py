"""Start a private local fixture server and run the distributed checks."""
import subprocess,sys,socket,time,json,os
from pathlib import Path
root=Path(__file__).resolve().parents[1]
(root/'evidence').mkdir(exist_ok=True)
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
server=subprocess.Popen([sys.executable,'-m','http.server',str(port),'--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
results=[]
try:
 for _ in range(100):
  try:
   with socket.create_connection(('127.0.0.1',port),timeout=.1):break
  except OSError:time.sleep(.05)
 else:raise RuntimeError('Fixture server did not start')
 commands=[('unit',['node','--test',*[str(p.relative_to(root)) for p in sorted((root/'tests').glob('*.test.mjs'))]]),('parity',['node','tests/parity_browser.cjs',f'http://127.0.0.1:{port}/']),('e2e',['node','tests/e2e_agent.cjs',f'http://127.0.0.1:{port}/'])]
 if (root/'tests/adversarial_browser.cjs').exists():commands.append(('adversarial',['node','tests/adversarial_browser.cjs',f'http://127.0.0.1:{port}/']))
 for name,cmd in commands:
  p=subprocess.run(cmd,cwd=root,capture_output=True,text=True,timeout=150)
  (root/'evidence'/f'{name}.txt').write_text(p.stdout+p.stderr)
  results.append({'test':name,'returncode':p.returncode});print(name,p.returncode,flush=True)
 (root/'evidence/run.json').write_text(json.dumps(results,indent=2))
finally:server.terminate();server.wait()
if any(x['returncode'] for x in results):sys.exit(1)
