"""Export css/tokens.css to W3C Design Tokens (DTCG) JSON for any toolkit.

Writes tokens/player.tokens.json: primitives, semantic colours resolved per theme
(nightswim-light, nightswim-dark, cutting-light, cutting-dark, oled, high-contrast), type in px and pt,
spacing, radius, motion (durations + the "swim" curve as spring parameters).
Usage (from design/claude-goat):  python tokens/export_tokens.py
"""
import json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
css = (ROOT / 'css' / 'tokens.css').read_text(encoding='utf-8')

def block(selector):
    m = re.search(re.escape(selector) + r'\s*\{(.*?)\n\}', css, re.S)
    return m.group(1) if m else ''

def decls(text):
    out = {}
    for name, val in re.findall(r'--([\w-]+):\s*([^;]+);', text):
        out[name] = val.strip()
    return out

base = decls(block(':root '))
cut = decls(block(':root[data-palette="cutting"]'))
oled = decls(block(':root[data-contrast="oled"]'))
high = decls(block(':root[data-contrast="high"]'))

def resolve(v, scope, scheme, depth=0):
    """Resolve var() and light-dark() to a concrete value for one scheme."""
    if depth > 8: return v
    m = re.fullmatch(r'light-dark\((.+)\)', v)
    if m:
        depth_, parts, cur = 0, [], ''
        for ch in m.group(1):
            if ch == '(': depth_ += 1
            if ch == ')': depth_ -= 1
            if ch == ',' and depth_ == 0: parts.append(cur); cur = ''
            else: cur += ch
        parts.append(cur)
        v = parts[0 if scheme == 'light' else 1].strip()
    m = re.fullmatch(r'var\(--([\w-]+)\)', v)
    if m and m.group(1) in scope:
        return resolve(scope[m.group(1)], scope, scheme, depth + 1)
    return v

SEMANTIC = ['bg', 'surface', 'raised', 'sunken', 'border', 'border-strong', 'text', 'muted', 'accent', 'accent-strong', 'accent-tint',
            'on-accent', 'second', 'second-tint', 'focus', 'ok', 'warn', 'bad', 'ok-tint', 'warn-tint', 'bad-tint',
            'osd-bg', 'osd-bg-solid', 'osd-text', 'osd-muted', 'osd-accent', 'stage',
            'tooltip-bg', 'tooltip-text', 'scrollbar-thumb', 'selection-bg', 'range-track', 'range-thumb']

def theme(overrides, scheme, extra=None):
    scope = {**base, **overrides, **(extra or {})}
    return {k: {'$type': 'color', '$value': resolve(scope[k], scope, scheme)} for k in SEMANTIC if k in scope}

themes = {
    'nightswim-dark': theme({}, 'dark'), 'nightswim-light': theme({}, 'light'),
    'cutting-dark': theme(cut, 'dark'), 'cutting-light': theme(cut, 'light'),
    'oled': theme(oled, 'dark'), 'high-contrast': theme(high, 'dark'),
}

prim = {k: {'$type': 'color', '$value': v} for k, v in base.items() if re.fullmatch(r'#[0-9A-Fa-f]{3,8}', v)}
px = lambda k: float(re.search(r'([\d.]+)px', base[k]).group(1))
fs = {k[3:]: {'$type': 'dimension', '$value': f"{px(k)}px", '$extensions': {'pt': round(px(k) * .75, 2), 'scalesWith': 'ui-scale (Large UI = 1.18)'}}
      for k in base if k.startswith('fs-') and k != 'fs-4xl'}
space = {k: {'$type': 'dimension', '$value': base[k]} for k in base if re.fullmatch(r's-?\d|s-1', k)}
radius = {k[2:]: {'$type': 'dimension', '$value': base[k]} for k in base if k.startswith('r-')}
dur = {k[4:]: {'$type': 'duration', '$value': base[k]} for k in base if k.startswith('dur-')}

tokens = {
    '$description': 'Player design tokens (Nightswim). Generated from css/tokens.css by tokens/export_tokens.py. Semantic colours are resolved per theme.',
    'color': {'primitive': prim, 'theme': themes},
    'font': {
        'family': {'display': {'$type': 'fontFamily', '$value': ['Mozilla Headline', 'Satoshi', 'sans-serif'], '$extensions': {'width': '76-80%', 'weight': 700, 'tracking': '-0.015em'}},
                   'ui': {'$type': 'fontFamily', '$value': ['Satoshi', 'Segoe UI Variable Text', 'system-ui', 'sans-serif']},
                   'mono': {'$type': 'fontFamily', '$value': ['Spline Sans Mono', 'Cascadia Mono', 'monospace']}},
        'size': fs,
    },
    'space': space,
    'radius': radius,
    'size': {'row': {'$type': 'dimension', '$value': '32px'}, 'control': {'$type': 'dimension', '$value': '32px'},
             'hit-pointer': {'$type': 'dimension', '$value': '36px'}, 'hit-touch': {'$type': 'dimension', '$value': '44px'},
             'titlebar': {'$type': 'dimension', '$value': '40px'}, 'island-margin': {'$type': 'dimension', '$value': '14px'},
             'island-max-width': {'$type': 'dimension', '$value': '1240px'}},
    'motion': {
        'duration': dur,
        'easing': {
            'out': {'$type': 'cubicBezier', '$value': [0.22, 0.9, 0.3, 1]},
            'in-out': {'$type': 'cubicBezier', '$value': [0.65, 0, 0.35, 1]},
            'float': {'$type': 'cubicBezier', '$value': [0.33, 0, 0.2, 1]},
            'swim': {'$type': 'spring', '$value': {'stiffness': 260, 'damping': 24, 'mass': 1},
                     '$description': 'Soft spring, about 4% overshoot, settles in about 380 ms. CSS approximation: linear(0, .22 9%, .6 22%, .87 36%, 1.02 50%, 1.04 58%, 1.01 72%, 1)'},
        },
    },
    'blur': {'glass': {'$type': 'dimension', '$value': '16px', '$description': 'Over video only. 0 when Reduce transparency is on.'}},
}
out = ROOT / 'tokens' / 'player.tokens.json'
out.write_text(json.dumps(tokens, indent=2, ensure_ascii=False), encoding='utf-8')
print('wrote', out, '·', sum(len(t) for t in themes.values()), 'theme colours')
