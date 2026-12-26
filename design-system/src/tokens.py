"""Design tokens: the one place where a colour, a size or a font of the interface is written.

build.py turns them into tokens.json and into web/css/tokens.css, which the site loads.
"""

C=[
("ground","#07090f","Black-blue behind text inputs, minimap and content wells."),
("panel","#12151f","Body of every panel, tooltip and window. Main ground for text."),
("panel-raised","#1c2029","Inset group inside a panel."),
("row","#2a2d35","List row and section bar."),
("row-hot","#3c3b3b","Selected or hovered row; pairs with a gold-200 border."),
("slate","#4c5366","1px border of rows, checkboxes and secondary controls. Decorative on panel; state is never shown by it alone."),
("slate-light","#777d86","Scrollbar thumb, input border and separators that carry meaning."),
("text","#c2c4cc","Body copy on panel, panel-raised, row and row-hot."),
("text-strong","#f2f3f6","Emphasis inside body copy, numbers, inactive tabs. Same grounds as text."),
("text-muted","#9799a0","Secondary labels and placeholders on ground, panel and row."),
("gold-100","#f9ecd2","Highlight at the top of metal and of title gradients."),
("gold-200","#e5d2ac","Titles, active tab, selected border, focus ring. On ground, panel, row and row-hot."),
("gold-300","#c7b28a","Lower stop of the title gradient; small ornaments. On panel."),
("gold-400","#a99670","Middle of metal gradients. Ornament and borders."),
("gold-500","#8c7e62","Outline of panels, tooltips and windows."),
("gold-700","#4c473d","Shadow side of metal; pressed controls."),
("gold-term","#dcb45a","Game terms inside a sentence that open a nested tooltip. On panel, row and card grounds."),
("bronze-dark","#2b2019","Leather and dark wood of the turn wheel and of large rings."),
("close","#4a1622","Fill of the close button."),
("positive","#6fc262","Gains, growth, completed goals. Always with a plus sign, an up shape or a check."),
("negative","#f0776b","Losses, crises, blocked actions. Always with a minus sign, a down shape or a word."),
("link","#5fb0f5","Rule words that change the result, such as VETO or SUBSTITUI. On panel."),
("y-food","#80b34d","Food output."),
("y-production","#e8996b","Production. Text on panel and top bar."),
("y-gold","#f6ce55","Money: GDP, budget, cost."),
("y-science","#8fbbe6","Knowledge and research."),
("y-culture","#b3a8ee","Culture."),
("y-approval","#f2b179","Approval of the government."),
("y-support","#a6d9c1","Political support in Congress."),
("y-faith","#f1e6c8","Faith: people who follow a religion."),
("y-people","#dfe3ea","Population."),
("area-security","#40151c","Card ground, lower stop: security and defence."),
("area-congress","#1b2b58","Card ground, lower stop: Congress and politics."),
("area-economy","#4c2e17","Card ground, lower stop: economy and budget."),
("area-knowledge","#1d3b4c","Card ground, lower stop: education and science."),
("area-social","#34112e","Card ground, lower stop: social programmes and culture."),
("area-land","#1c4420","Card ground, lower stop: land and climate; also a completed goal."),
("area-general","#343556","Card ground, lower stop: anything without an area."),
]
def st(n,s,l,w,ls="0",u="",sample=None,f=None):
    d=dict(name=n,fontSize=s,lineHeight=l,fontWeight=w,letterSpacing=ls,usage=u)
    if sample:d["sample"]=sample
    if f:d["family"]=f
    return d
T={"name":"Brasil em Hexágonos","version":1,
"color":{"themes":[{"id":"dark","name":"Dark"}],"tokens":[dict(name=n,value={"dark":v},usage=u) for n,v,u in C]},
"type":{"fonts":[dict(family="Petrona",file=f"fonts/Petrona-{w}.woff2",weight=str(w)) for w in(400,500,600)]+[dict(family="Figtree",file=f"fonts/Figtree-{w}.woff2",weight=str(w)) for w in(400,500,700)],
"families":{"title":"Petrona, Georgia, serif","body":"Figtree, system-ui, sans-serif"},
"groups":[{"name":"Titles","family":"title","styles":[
 st("title-hero","40px","44px",500,"0.12em","Uppercase. Full-screen announcement: a new term, a crisis, the end of the game.","NOVO MANDATO"),
 st("title-window","24px","30px",500,"0.12em","Uppercase, with the gold gradient. One per panel or window.","RECIFE"),
 st("title-tab","18px","24px",500,"0.15em","Uppercase. Tabs and large buttons.","PRODUÇÃO"),
 st("title-item","17px","22px",500,"0.09em","Uppercase. Name of a list row, card or button.","RETOMAR CRECHE"),
 st("title-section","15px","20px",500,"0.06em","Uppercase. Section bars and captions between lines.","OBRAS E SERVIÇOS"),
 st("numeral","17px","22px",500,"0.01em","Top bar values, turn counter, counters under the dock rings.","R$ 10,9 tri  Mês 16")]},
 {"name":"Text","family":"body","styles":[
 st("body","16px","24px",400,"0","Descriptions, tooltips, rows.","Valor adicionado da agropecuária em 2021."),
 st("body-strong","16px","24px",700,"0","Values and terms inside a sentence.","+2 de apoio"),
 st("body-small","14px","20px",400,"0","Secondary lines, sources and notes.","Fonte: IBGE, Censo 2022"),
 st("tag","12px","16px",500,"0.04em","Uppercase tags in a pill.","DECRETO")]}]},
"spacing":{"tokens":[dict(name=f"space-{n}",value=v,usage=u) for n,v,u in[("1","4px","Icon to number; gap between card rows' lines."),("2","8px","Gap between list rows, tiles and dock buttons."),("3","12px","Padding of rows and tooltips on a phone."),("4","16px","Padding of tooltips and cards; screen margin of the HUD."),("6","24px","Side padding of panels; gap between groups."),("8","32px","Top bar height; space under a window title."),("touch","44px","Smallest touch target.")]]},
"radius":{"tokens":[dict(name="radius-0",value="0px",usage="Panels, rows, buttons, inputs. Square is the rule."),dict(name="radius-tile",value="4px",usage="Yield tiles and resource squares."),dict(name="radius-pill",value="999px",usage="Tags only."),dict(name="radius-round",value="50%",usage="Dock rings, seals and portraits of works.")]},
"shadow":{"tokens":[dict(name="shadow-panel",value="0 12px 32px rgba(0,0,0,0.55)",usage="Panels and windows over the map."),dict(name="shadow-tooltip",value="0 6px 16px rgba(0,0,0,0.6)",usage="Tooltips."),dict(name="shadow-ring",value="0 3px 8px rgba(0,0,0,0.6)",usage="Round buttons over the map.")]}}


def css() -> str:
    """The tokens and the two font families, as the site and the examples load them."""
    out = [":root {"]
    out += [f"  --{n}: {v};" for n, v, _ in C]
    out += [f"  --{t['name']}: {t['value']};" for k in ("spacing", "radius", "shadow") for t in T[k]["tokens"]]
    out += ["  --font-title: Petrona, Georgia, serif;", "  --font-body: Figtree, system-ui, sans-serif;", "}"]
    out += [f"@font-face {{ font-family: {f['family']}; src: url({f['file']}) format(\"woff2\"); font-weight: {f['weight']}; font-display: swap; }}"
            for f in T["type"]["fonts"]]
    return "\n".join(out) + "\n"


def contrast(a: str, b: str) -> float:
    """WCAG contrast between two tokens."""
    def lum(h):
        c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
        return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
    value = {n: v for n, v, _ in C}
    x, y = sorted((lum(value[a]), lum(value[b])), reverse=True)
    return (x + .05) / (y + .05)
