// Shared volume multipliers preserve each game's own mix.
(() => {
  if (window.BuiSound) return;
  const key = 'buio:mix:v1';
  const defaults = { master: 85, music: 85, effects: 85, ambience: 65, muted: false };
  const channels = ['master','music','effects','ambience'];
  const presets = [null,[85,0,15,0],[85,25,50,35],[90,45,75,65]];
  function read() {
    const mix = { ...defaults };
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      for (const k of Object.keys(mix)) {
        const n = saved?.[k];
        if (k === 'muted') mix[k] = n === true;
        else if (Number.isFinite(n)) mix[k] = Math.max(0, Math.min(100, n));
      }
    } catch {}
    return mix;
  }
  let settings = read(), context, out;
  const buses = new Set();
  const level = channel => settings.muted || document.hidden ? 0 : settings.master * settings[channel] / 10000;
  const cache = new WeakMap();
  function bus(target, channel) {
    let routes = cache.get(target);
    if (!routes) cache.set(target, routes = new Map());
    if (routes.has(channel)) return routes.get(channel);
    const node = target.context.createGain();
    node.gain.value = level(channel);
    node.connect(target);
    routes.set(channel, node);
    buses.add({node, channel});
    return node;
  }
  function update(save = true) {
    if (!level('effects')) hush();
    if (save) try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
    for (const entry of buses) {
      const {node, channel} = entry;
      if (node.context.state === 'closed') buses.delete(entry);
      else node.gain.setTargetAtTime(level(channel), node.context.currentTime, .015);
    }
    window.dispatchEvent(new Event('buio-mix'));
  }
  window.addEventListener('storage', e => {
    if (!e.key || e.key === key) { settings = read(); update(false); }
  });
  document.addEventListener('visibilitychange', () => update(false));
  const active = new Set();
  function hush() {
    for (const osc of active) osc.stop();
    active.clear();
  }
  const mediaPlaying = () => window.speechSynthesis?.speaking || window.speechSynthesis?.pending ||
    [...document.querySelectorAll('audio,video')].some(el => !el.paused && !el.ended && !el.muted);
  document.addEventListener('play', hush, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
  function unlock() {
    try {
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        out = bus(context.destination, 'effects');
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      if (!player || player.paused) syncMusic();
    } catch {}
  }
  let armed = false;
  function arm() {
    if (armed) return;
    armed = true;
    for (const event of ['pointerdown','keydown','touchend']) {
      window.addEventListener(event, unlock, { capture:true, passive:true });
    }
  }
  // Short percussive UI cues. Higher harmonics decay before the fundamental.
  const cues = {
    welcome:[523,784,988], tap:[660], tile:[740], select:[587,880], saved:[659,880],
    join:[494,740,988], word:[659,831,988], ink:[523,784], retry:[294,247],
    tick3:[392], tick2:[494], tick1:[587], open:[784,1175], claimed:[349,523],
    correct:[659,988], wrong:[330,294], streak3:[523,659,784],
    streak5:[659,784,988,1319], streak10:[523,659,784,988,1568],
    reward:[784,988,1319,1568], complete:[523,659,784,1047], perfect:[659,784,988,1319,1568,1976]
  };
  let lastTap = -Infinity;
  function play(name) {
    if (mediaPlaying() || active.size >= 24) return;
    const small = ['tap','tile','select','saved'].includes(name);
    if (small && performance.now() - lastTap < 90) return;
    if (small) lastTap = performance.now();
    if (!cues[name] || !level('effects') || context?.state !== 'running') return;
    const long = ['perfect','complete','reward'].includes(name);
    const soft = name === 'wrong' || name === 'retry' || small;
    cues[name].forEach((hz, i) => {
      const t = context.currentTime + i * (long ? .115 : .064);
      for (const ratio of [1,2.01]) {
        const osc = context.createOscillator(), g = context.createGain();
        osc.type = name === 'claimed' ? 'triangle' : 'sine';
        osc.frequency.value = hz * ratio;
        const end = t + (ratio > 1 ? .085 : long ? .56 : small ? .105 : .23);
        g.gain.setValueAtTime(0,t);
        g.gain.linearRampToValueAtTime((soft ? .075 : .21) / ratio ** 3,t+.007);
        g.gain.exponentialRampToValueAtTime(.0001,end);
        osc.connect(g).connect(out);
        active.add(osc); osc.onended = () => active.delete(osc);
        osc.start(t); osc.stop(end+.01);
      }
    });
  }
  // The home and lobby tracks are independent opt-ins. Only fetch on a gesture.
  const flags = { school:false, lobby:false };
  const flagKey = name => 'buio:music:' + name;
  function readFlags() {
    for (const name of Object.keys(flags)) {
      try { flags[name] = localStorage.getItem(flagKey(name)) === '1'; } catch {}
    }
  }
  readFlags();
  let scene = '', player, musicGain, fadeTimer, leaving = false;
  function syncMusic() {
    const audible = flags[scene] && level('music') && !leaving;
    clearTimeout(fadeTimer);
    if (!audible) {
      if (player && !player.paused) {
        musicGain.gain.setTargetAtTime(0, context.currentTime, .06);
        if (document.hidden || leaving) player.pause();
        else fadeTimer = setTimeout(() => player.pause(), 360);
      }
      return;
    }
    if (!context || !context.createMediaElementSource) return;
    if (!player) {
      player = new Audio();
      player.loop = true;
      musicGain = context.createGain();
      musicGain.gain.value = 0;
      context.createMediaElementSource(player).connect(musicGain).connect(bus(context.destination,'music'));
    }
    if (player.dataset.scene !== scene) {
      player.dataset.scene = scene;
      player.src = '/shared/art/sound/' + scene + '.mp3';
    }
    musicGain.gain.setTargetAtTime(.24, context.currentTime, .32);
    if (player.paused) player.play().catch(() => {});
  }
  function setScene(name) {
    scene = Object.prototype.hasOwnProperty.call(flags,name) ? name : '';
    syncMusic();
  }
  window.addEventListener('storage', e => {
    if (!e.key || e.key.startsWith('buio:music:')) { readFlags(); update(false); }
  });
  window.addEventListener('buio-mix',syncMusic);
  window.addEventListener('pagehide',()=>{ leaving=true; syncMusic(); hush(); });
  window.addEventListener('pageshow',()=>{ leaving=false; syncMusic(); });
  window.BuiSound = {bus, arm, play, level, hush, setScene};
  if (document.currentScript?.hasAttribute('data-arm')) arm();
  if (!window.customElements) return;
  class MusicControl extends HTMLElement {
    connectedCallback() {
      const name = this.getAttribute('track');
      if (!Object.prototype.hasOwnProperty.call(flags,name)) return;
      const en = document.documentElement.lang.startsWith('en');
      const label = name === 'school' ? (en?'Home music':'首頁音樂') : (en?'Lobby music':'大廳音樂');
      const root = this.shadowRoot || this.attachShadow({mode:'open'});
      root.innerHTML = '<style>button{background:#eef5fa;color:#284761;border:1px solid #cedee8;border-radius:12px;font:600 14px system-ui;min-height:40px;padding:6px 10px;white-space:nowrap;cursor:pointer}button[aria-pressed=true]{color:white;background:#086f70}</style><button type="button"></button>';
      const btn = root.querySelector('button');
      this.refresh = () => {
        btn.setAttribute('aria-pressed',String(flags[name]));
        btn.textContent = '♫ ' + label + ' ' + (flags[name] ? (en?'On':'開') : (en?'Off':'關'));
        btn.title = flags[name] && !level('music') ? (en?'Check music volume in Settings':'請在設定調高音樂音量或解除靜音') : label;
      };
      btn.onclick = () => {
        flags[name] = !flags[name];
        try { localStorage.setItem(flagKey(name),flags[name]?'1':'0'); } catch {}
        unlock(); update(false);
      };
      window.addEventListener('buio-mix',this.refresh); this.refresh();
    }
    disconnectedCallback() { window.removeEventListener('buio-mix',this.refresh); }
  }
  customElements.define('buio-music',MusicControl);
  class SoundControl extends HTMLElement {
    connectedCallback() {
      const en = document.documentElement.lang.startsWith('en');
      const root = this.shadowRoot || this.attachShadow({mode:'open'});
      const compact = this.hasAttribute('compact');
      root.innerHTML = `<style>
        :host{display:block;color:#193d53;font:600 15px/1.5 system-ui}
        section{background:white;border:1px solid #d4e3ec;padding:18px;border-radius:18px}
        button,select{font:inherit;color:inherit;background:#ecf6fa;border:0;border-radius:12px;padding:8px;cursor:pointer}
        header,label{display:flex;align-items:center;justify-content:space-between;gap:8px}
        label{margin:13px 0}input{min-width:55px;width:45%;accent-color:#087f83}output{width:45px;text-align:right}
        small{font-weight:400;display:block;margin-top:10px}
      </style><${compact?'div':'section'}><header>${compact?'':en?'Sound':'聲音設定'}<button type="button"></button></header>
      ${compact?'':channels.map((k,i)=>`<label>${(en?['Master','Music','Effects','Ambience']:['總音量','背景音樂','互動音效','環境聲音'])[i]}<input type="range" min="0" max="100" data-key="${k}"><output></output></label>`).join('')+
      '<select aria-label="'+(en?'Preset':'聲音模式')+'">'+(en?['Custom','Classroom','Home','Game']:['自訂','課堂','家中學習','遊戲']).map(x=>'<option>'+x+'</option>').join('')+'</select> <button id="test" type="button">'+(en?'Preview':'試聽')+'</button><div style="display:flex;flex-wrap:wrap;gap:6px;margin:12px 0"><buio-music track="school"></buio-music><buio-music track="lobby"></buio-music></div><small>'+(en?'Saved automatically on this device. Teaching audio stays on.':'自動儲存於這部裝置，教學語音不受影響。')+'</small>'}
      </${compact?'div':'section'}>`;
      const button = root.querySelector('button');
      button.onclick = () => { settings.muted = !settings.muted; update(); };
      const preset = root.querySelector('select');
      if (preset) {
        preset.onchange = () => {
          const p = presets[preset.selectedIndex];
          if (p) { [settings.master,settings.music,settings.effects,settings.ambience] = p; settings.muted=false; update(); }
        };
        root.querySelector('#test').onclick = () => { unlock(); context?.resume().then(()=>play('reward')).catch(()=>{}); };
        root.querySelectorAll('input').forEach(el => el.oninput = () => {
          settings[el.dataset.key] = el.valueAsNumber; preset.selectedIndex = 0; update();
        });
      }
      this.refresh = () => {
        if (preset) preset.selectedIndex = Math.max(0, presets.findIndex(p => p && channels.every((k,i) => settings[k] === p[i])));
        const label = settings.muted ? (en?'Unmute':'開啟聲音') : (en?'Mute':'靜音');
        button.setAttribute('aria-pressed',String(settings.muted));
        button.title = label; button.setAttribute('aria-label',label);
        button.textContent = (settings.muted?'🔇':'🔊') + (compact?'':' '+label);
        root.querySelectorAll('input').forEach(el => {
          el.value = settings[el.dataset.key]; el.nextElementSibling.value = el.value+'%';
        });
      };
      window.addEventListener('buio-mix',this.refresh); this.refresh();
    }
    disconnectedCallback() { window.removeEventListener('buio-mix',this.refresh); }
  }
  customElements.define('buio-sound',SoundControl);
})();
