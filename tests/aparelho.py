# Roda a página /teste (a mesma que se abre no celular) em Chrome e em Safari (motor WebKit, perfil de iPhone).
# Inclui a leitura de laudos de laboratório e de imagem, com reconhecimento de texto (precisa de internet).
# Uso: python3 tests/aparelho.py [chromium|webkit ...]  -> sai com código 1 se houver falha.
import asyncio, os, subprocess, sys, time
from playwright.async_api import async_playwright
RAIZ = os.path.abspath(os.environ.get('RAIZ') or os.path.join(os.path.dirname(__file__), '..'))
PORTA = int(os.environ.get('PORTA', '8798'))
MOTORES = sys.argv[1:] or ['chromium', 'webkit']
async def roda(p, motor):
    if motor == 'webkit':
        b = await p.webkit.launch(); ctx = await b.new_context(**p.devices['iPhone 13'])
    else:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844})
    pg = await ctx.new_page(); erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)[:300]))
    await pg.goto(f'http://localhost:{PORTA}/teste/'); await pg.click('#go')
    await pg.wait_for_selector('#res.on', timeout=15 * 60 * 1000)
    txt = await pg.input_value('#txt'); await b.close()
    print(f'\n======== {motor.upper()} ========\n' + txt)
    if erros: print('Erros na página de teste:', erros)
    return ('Resultado: Sem falhas' in txt or 'Funcionou' in txt) and not erros
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORTA)], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.2)
    try:
        async with async_playwright() as p:
            ok = [await roda(p, m) for m in MOTORES]
    finally: srv.terminate()
    print('\n==> ' + ('SEM FALHAS' if all(ok) else 'FALHAS ENCONTRADAS'))
    sys.exit(0 if all(ok) else 1)
asyncio.run(main())
