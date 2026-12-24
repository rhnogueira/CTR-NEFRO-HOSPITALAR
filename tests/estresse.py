# Teste de estresse automático (modo demonstração, pacientes fictícios).
# Uso: python3 tests/estresse.py [pasta-do-site]   -> sai com código 1 se encontrar qualquer falha.
# Roda sozinho no GitHub a cada publicação (.github/workflows/teste.yml).
import asyncio, json, os, re, shutil, subprocess, sys, tempfile, time, random
from playwright.async_api import async_playwright
RAIZ = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
DADOS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dados-estresse.js'), encoding='utf-8').read()
PORTA = int(os.environ.get('PORTA', '8799'))
BASE = f'http://localhost:{PORTA}'
F = {'erros': [], 'console': [], 'largura': [], 'lentas': [], 'outros': []}

def prepara():
    d = tempfile.mkdtemp(prefix='teste-')
    shutil.copytree(RAIZ, d, dirs_exist_ok=True, ignore=shutil.ignore_patterns('.git', 'tests', '.github'))
    cfg = os.path.join(d, 'js', 'config.js'); s = open(cfg, encoding='utf-8').read()
    s = re.sub(r'export const firebaseConfig = \{.*?\};', 'export const firebaseConfig = null;', s, flags=re.S)
    s = re.sub(r"export const MONITOR_DSN = '.*?';", "export const MONITOR_DSN = '';", s)
    open(cfg, 'w', encoding='utf-8').write(s)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORTA)], cwd=d, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    return srv

def liga(pg, onde):
    ign = ('ERR_', 'Failed to load resource', 'favicon')
    pg.on('pageerror', lambda e: F['erros'].append([onde['w'], str(e)[:300]]))
    pg.on('console', lambda m: F['console'].append([onde['w'], m.text[:300]]) if m.type == 'error' and not any(x in m.text for x in ign) else None)
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))

async def largura(pg, onde):
    ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    if ov > 1:
        quem = await pg.evaluate("""(()=>{const W=document.documentElement.clientWidth;const o=[];document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect();if(r.right>W+1&&r.width>0){let a=e,c=false;while(a=a.parentElement){if(/(auto|scroll|hidden|clip)/.test(getComputedStyle(a).overflowX)){c=true;break}}if(!c)o.push(e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(e.classList.length?'.'+[...e.classList].join('.'):'')+' '+Math.round(r.right)+'px')}});return o.slice(-3)})()""")
        F['largura'].append([onde, ov, quem])

async def fecha(pg):
    for _ in range(6):
        for sel in ['#tok', '.modal-bg [data-close]', '.dlg [data-r="1"]']:
            if await pg.query_selector(sel):
                try: await pg.click(sel, timeout=1500)
                except Exception: pass
                await pg.wait_for_timeout(120); break
        else: break

def relatorio():
    total = sum(len(v) for v in F.values())
    print(json.dumps(F, ensure_ascii=False, indent=1))
    print(f'\n==> {"SEM FALHAS" if not total else f"{total} FALHA(S) ENCONTRADA(S)"}')
    sys.exit(1 if total else 0)

async def main():
    srv = prepara()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True)
            pg = await ctx.new_page(); onde = {'w': 'início'}; liga(pg, onde)
            await pg.goto(BASE + '/', wait_until='domcontentloaded'); await pg.evaluate(DADOS)
            t = time.time(); await pg.reload(wait_until='domcontentloaded')
            try: await pg.wait_for_selector('.shell', timeout=15000)
            except Exception: F['outros'].append('sistema não abriu em 15 s')
            await fecha(pg)
            ids = await pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('nefrohosp_v3')).pacientes)")
            tabs = ['hoje', 'cadastro', 'exames', 'dialise', 'acessos', 'evolucoes', 'documentos']
            for pid in ids:
                for tab in tabs if (pid.startswith('z') or random.random() < 0.2) else ['hoje']:
                    onde['w'] = f'{pid}/{tab}'; t0 = time.time()
                    await pg.evaluate(f"location.hash='#/p/{pid}/{tab}'"); await pg.wait_for_timeout(50); await fecha(pg)
                    if time.time() - t0 > 2: F['lentas'].append([onde['w'], round(time.time() - t0, 1)])
                    await largura(pg, onde['w'])
                    if tab == 'hoje':
                        pv = await pg.evaluate("document.querySelector('#prev')?.textContent || ''")
                        if re.search(r'undefined|NaN|\[object', pv): F['outros'].append(f'evolução com texto inválido ({pid})')
                        if re.search('[–—]', pv): F['outros'].append(f'evolução com travessão ({pid})')
            await pg.evaluate("location.hash='#/p/p0/hoje'"); await pg.wait_for_timeout(300); await fecha(pg)
            for _ in range(30):
                try: await pg.click('#bprox', timeout=2000)
                except Exception: break
            for h in ['hmsb', 'chjc', 'hmc']:
                bt = await pg.query_selector(f'.hseg button[data-h={h}]')
                if bt:
                    try: await bt.click(timeout=1500)
                    except Exception: pass
                for v in ['#/', '#/agenda', '#/passagem', '#/importar', '#/antigos', '#/mais', '#/calc', '#/enfermagem']:
                    onde['w'] = f'{h} {v}'; await pg.evaluate(f"location.hash='{v}'"); await pg.wait_for_timeout(200); await fecha(pg); await largura(pg, onde['w'])
            await pg.set_viewport_size({'width': 320, 'height': 640})
            for h in ['#/', '#/p/p0/hoje', '#/p/p0/exames', '#/p/p0/dialise', '#/agenda', '#/passagem', '#/enfermagem', '#/mais', '#/p/z3/hoje', '#/p/z3/cadastro']:
                onde['w'] = f'320px {h}'; await pg.evaluate(f"location.hash='{h}'"); await pg.wait_for_timeout(350); await fecha(pg); await largura(pg, onde['w'])
            if await pg.evaluate('window.__xss || null'): F['outros'].append('CÓDIGO INJETADO FOI EXECUTADO (falha de segurança)')
            await b.close()
    finally:
        srv.terminate()
    relatorio()

asyncio.run(main())
