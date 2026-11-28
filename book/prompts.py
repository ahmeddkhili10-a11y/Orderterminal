# The Prompt Pack as a plain text file (copy-paste friendly), made from the book's own source so the
# two never differ.   python3 prompts.py  →  dist/The Prompt Pack (copy and paste).txt
import os
import re

here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, 'src', '09-prompt-pack.md'), encoding='utf-8').read()

out = [
    'THE PROMPT PACK  ·  Build Your Own Crypto Trading Terminal  ·  by Quincy Gininda',
    '=' * 78,
    '',
    'Copy a prompt from between its lines, paste it into your AI coding assistant, and fill in',
    'the [BRACKETS]. Never paste an API key, private key, seed phrase or bot token into any chat.',
    'Book 09 (the PDF) explains how to use them and why they work.',
    '',
]
section = None
for m in re.finditer(r'^(#{1,2}) (.+)$|^:::prompt (.+)\n([\s\S]*?)^:::\s*$', src, re.M):
    if m.group(1):
        title = m.group(2).strip()
        if m.group(1) == '#':
            out += ['', '', '#' * 78, '#  ' + title.upper(), '#' * 78]
        else:
            out += ['', '-- ' + title + ' ' + '-' * max(3, 74 - len(title))]
        continue
    title, body = m.group(3).strip(), m.group(4).strip()
    body = re.sub(r'\*\*(.+?)\*\*', r'\1', body)
    body = body.replace('`', '')
    out += ['', '+' + '-' * 77, '| PROMPT: ' + title, '+' + '-' * 77, '', body, '', '+' + '-' * 77]

dest = os.path.join(here, 'dist', 'The Prompt Pack (copy and paste).txt')
open(dest, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print(dest, sum(1 for l in out if l.startswith('| PROMPT:')), 'prompts')
