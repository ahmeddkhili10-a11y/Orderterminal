# Helpers for build.mjs.
#   pdftool.py pages <pdf>                                  -> JSON [[title, page], ...] of every bookmark, in order
#   pdftool.py merge <cover> <body> <out> <title> <author> <subject>
import json, sys
import pypdf

def flat(reader, items, out):
    for x in items:
        if isinstance(x, list):
            flat(reader, x, out)
        else:
            out.append([x.title, reader.get_destination_page_number(x) + 1])
    return out

if sys.argv[1] == 'pages':
    r = pypdf.PdfReader(sys.argv[2])
    print(json.dumps(flat(r, r.outline, [])))
elif sys.argv[1] == 'merge':
    cover, body, out, title, author, subject = sys.argv[2:8]
    w = pypdf.PdfWriter()
    w.append(cover, import_outline=False)
    w.add_outline_item('Cover', 0)
    w.append(body, import_outline=True)
    w.add_metadata({'/Title': title, '/Author': author, '/Subject': subject, '/Creator': 'Novus Ordo',
                    '/Keywords': 'crypto trading terminal, build your own, electron, order flow, quant, backtesting, trading bot, hyperliquid'})
    w.page_mode = '/UseOutlines'
    with open(out, 'wb') as f:
        w.write(f)
