import os, shutil
SRC='/home/user/zilloagent/couch-game'
JSM='/tmp/claude-0/-home-user/82b41f65-553b-5c9e-9521-3a39b1ca6be5/scratchpad/threepkg/node_modules/three/examples/jsm'
WWW=SRC+'/app/www'
for n in ['vendor','assets','index.html']:
    p=os.path.join(WWW,n)
    if os.path.isdir(p): shutil.rmtree(p)
    elif os.path.isfile(p): os.remove(p)
os.makedirs(WWW+'/vendor/jsm', exist_ok=True); os.makedirs(WWW+'/assets', exist_ok=True)
for f in ['three.module.min.js','GLTFLoader.js','RoomEnvironment.js','BufferGeometryUtils.js','LICENSE']:
    shutil.copy(SRC+'/vendor/'+f, WWW+'/vendor/'+f)
for sub in ['postprocessing','shaders','math']:
    shutil.copytree(JSM+'/'+sub, WWW+'/vendor/jsm/'+sub)
shutil.copy(SRC+'/assets/scene.glb', WWW+'/assets/scene.glb')
s=open(SRC+'/index.html').read()
def rep(a,b):
    global s
    assert a in s, a[:60]
    s=s.replace(a,b)
for mod in ['EffectComposer','RenderPass','SSAOPass','UnrealBloomPass','OutputPass']:
    rep("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/%s.js"%mod, "./vendor/jsm/postprocessing/%s.js"%mod)
assert 'cdn.jsdelivr' not in s
# viewport-fit cover for notch
rep('content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">',
    'content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">')
# safe-area insets (same approach as web pack)
rep('html, body { margin: 0; height: 100%; overflow: hidden; background: #1b1410; color: #fff;',
    'html, body { margin: 0; height: 100%; overflow: hidden; background: #1b1410; color: #fff; padding: env(safe-area-inset-top,0) 0 env(safe-area-inset-bottom,0);')
rep('#hud { position: fixed; top: 0; left: 0; right: 0; padding: 14px 16px; pointer-events: none;',
    '#hud { position: fixed; top: 0; left: 0; right: 0; padding: calc(14px + env(safe-area-inset-top,0)) max(16px,env(safe-area-inset-right,0)) 14px max(16px,env(safe-area-inset-left,0)); pointer-events: none;')
rep('.chip { position: fixed; top: 10px;', '.chip { position: fixed; top: calc(10px + env(safe-area-inset-top,0));')
rep('#shopBtn { position: fixed; bottom: 16px;', '#shopBtn { position: fixed; bottom: calc(16px + env(safe-area-inset-bottom,0));')
rep('#modeBtn { position: fixed; bottom: 16px;', '#modeBtn { position: fixed; bottom: calc(16px + env(safe-area-inset-bottom,0));')
open(WWW+'/index.html','w').write(s)
print('app www rebuilt with safe-area; index', len(s))
