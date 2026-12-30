# Monta terceiros/titulo/identifica-titulo.woff2, a letra dos títulos e do nome Identifica+.
# É a Hubot Sans na largura 125 e no peso 650, só com as letras do português: 12 KB em vez de 90 KB.
# A licença pede outro nome para a versão modificada, por isso "Identifica Titulo".
#   npm install @fontsource-variable/hubot-sans ; pip install fonttools brotli   (fora deste repositório)
#   python3 ferramentas/titulo.py <node_modules>
import os
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

PACOTE = os.path.join(sys.argv[1], '@fontsource-variable/hubot-sans')
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DESTINO = os.path.join(RAIZ, 'terceiros/titulo/identifica-titulo.woff2')
LETRAS = ''.join(map(chr, range(0x20, 0x7f))) + 'ÀÁÂÃÇÉÊÍÓÔÕÚÜàáâãçéêíóôõúüªº°–—‘’“”…·×•\u00a0'

fonte = instancer.instantiateVariableFont(TTFont(os.path.join(PACOTE, 'files/hubot-sans-latin-wdth-normal.woff2')), {'wght': 650, 'wdth': 125})
opcoes = subset.Options(layout_features=['kern', 'liga', 'mark', 'mkmk', 'ccmp', 'locl'], name_IDs=[0, 1, 2, 3, 4, 5, 6, 13, 14], notdef_outline=True, hinting=False)
corte = subset.Subsetter(opcoes)
corte.populate(text=LETRAS)
corte.subset(fonte)
NOMES = {1: 'Identifica Titulo', 2: 'Regular', 3: 'IdentificaTitulo', 4: 'Identifica Titulo', 6: 'IdentificaTitulo'}
for r in list(fonte['name'].names):
    if r.nameID in NOMES:
        fonte['name'].setName(NOMES[r.nameID], r.nameID, r.platformID, r.platEncID, r.langID)

os.makedirs(os.path.dirname(DESTINO), exist_ok=True)
fonte.flavor = 'woff2'
fonte.save(DESTINO)
with open(os.path.join(PACOTE, 'LICENSE'), encoding='utf-8') as de, open(os.path.join(RAIZ, 'licencas/hubot-sans-LICENSE.txt'), 'w', encoding='utf-8') as para:
    para.write(de.read())
print(os.path.getsize(DESTINO), 'bytes')
