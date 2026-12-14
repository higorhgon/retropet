# RetroPet

Layout para o [Herdr](https://herdr.dev) desktop: barra lateral, abas e molduras em pixel art, e cada agente vira um bichinho virtual. Um Digimon que dorme quando o agente está parado, pula quando ele trabalha e chama você quando precisa de resposta.

*A pixel-art layout for the Herdr desktop app where every agent is a virtual pet: a Digimon that sleeps while the agent is idle, hops while it works and calls you when it needs an answer. See [RECIPE.md](RECIPE.md).*

![RetroPet](preview.png)

![Os Digimons](preview-pets.png)

## Instalar

```sh
git clone https://github.com/higorhgon/retropet
cd retropet
bash install.sh
herdr-app do layout.switch '{"name":"retropet"}'
```

O instalador aponta o Herdr para os arquivos do clone. Para atualizar, rode `git pull --ff-only` no clone e reabra o Herdr. Se você já instalou o RetroPet copiando os arquivos, mova a instalação antiga para um backup antes de rodar `bash install.sh`.

Depois junte o `keys.json` daqui ao seu `~/.config/herdr-app/keys.json` (as chaves de `global` e a seção `mod:retropet-prefix`). Sem isso o layout funciona, mas sem o prefix e sem a troca de Digimon.

`Ctrl+Shift+L` alterna entre os layouts. Para remover o RetroPet, apague os links da instalação.

## O que faz

- **Agentes como bichinhos.** 14 Digimons (Koromon, Tsunomon, Agumon, Agumon Black, Patamon, Tentomon, Gabumon, Veemon, Guilmon, Pico Devimon, Gomamon, Terriermon, Lopmon, Impmon), um por agente, sorteado pelo endereço.
  - trabalhando: pula entre duas posições, como num V-pet;
  - parado: dorme (com um "z" no canto);
  - precisa de você: alterna com a pose de ataque;
  - não clique no Digimon: ele detesta ser cutucado e passa 3 segundos pulando bravo (pose do quadro 3).
- `Ctrl+Shift+D` troca o Digimon do agente em foco.
- **Prefix estilo tmux:** `Ctrl+B` (ou `Ctrl+Space`) arma o prefix e a aba atual fica com contorno laranja; a tecla seguinte roda um comando de `mods/retropet-prefix/bindings.json` (`v`/`h` dividem, `c` nova aba, `b` recolhe a barra lateral, `f` Files, `Shift+G` Changes, `?` atalhos...).
- Barra lateral, abas, molduras dos terminais, painéis Files/Changes e barra de status em pixel art, com fonte VGA.
- Em **Settings → Look**, escolha o espaço entre painéis, a ação do botão da barra lateral, a marca dos espaços e se os ajudantes começam abertos ou recolhidos. Em **Layout font**, **Default** usa a fonte de interface e os tamanhos do Herdr, e **RetroPet** mantém as fontes e os tamanhos pixelados.

Os mods não acessam a rede. `retropet-spaces` roda `git` e `hc machine` (como o mod original do Herdr), e `retropet-prefix` usa `hc keys` para mandar o próprio prefix ao terminal.

## Créditos

Construído sobre [herdr-pixel-layout](https://github.com/murtuzaalisurti/herdr-pixel-layout) e [herdr-retro](https://github.com/MarlonAzevedo/herdr-retro), com sprites de [wayland-vpets](https://github.com/furudbat/wayland-vpets). Digimon é marca da Bandai, Akiyoshi Hongo e Toei Animation; projeto gratuito e sem fins comerciais. Licenças e detalhes em [NOTICE](NOTICE).
