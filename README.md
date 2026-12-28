# Pokédex

Site publicado no GitHub Pages: <https://cristianoandrey.github.io/Pokedex/>

## Batalhas online

A Pokédex continua hospedada no GitHub Pages. As salas e os turnos da batalha usam o Firebase Realtime Database; a autenticação anônima do Firebase identifica cada navegador sem exigir cadastro. O outro jogador precisa abrir o mesmo site, escolher seu time salvo e informar o código da sala.

### Configuração do Firebase

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/) e adicione um aplicativo Web.
2. A configuração do aplicativo Web e a URL do Realtime Database já estão preenchidas em `js/firebase-config.js`. Confirme que a URL corresponde à mostrada na página **Realtime Database** do console.
3. Em **Authentication → Sign-in method**, habilite **Anonymous**.
4. Em **Realtime Database**, crie o banco e publique as regras de `database.rules.json` na aba **Rules**.
5. Em **Authentication → Settings → Authorized domains**, confira se `cristianoandrey.github.io` está autorizado. Adicione também `localhost` se for testar localmente.
6. Envie os arquivos ao repositório e abra o site pelo endereço do GitHub Pages. As batalhas usam módulos JavaScript e não funcionarão abrindo o HTML diretamente como `file://`.

O arquivo `js/firebase-config.js` contém a configuração pública do aplicativo Web; não coloque senhas, chaves privadas ou credenciais de servidor nele. O SDK de Analytics do exemplo do Firebase não é necessário para as batalhas. As regras restringem a leitura das salas aos dois participantes e permitem a entrada do adversário enquanto uma sala aguarda jogador.

### Como jogar

- Salve pelo menos um Pokémon nos espaços semanais.
- Escolha de um a seis Pokémon para o time.
- Crie uma sala e compartilhe o código de oito caracteres, ou informe o código recebido para entrar.
- A batalha é por turnos. Os atributos de ataque e defesa vêm da PokéAPI; o HP e o histórico são sincronizados em tempo real.

### Limitações desta versão

É um modo casual: o estado e os cálculos da batalha são executados no navegador dos participantes. As regras impedem que outros usuários leiam ou escrevam na sala, mas não tornam a batalha resistente a trapaças por um dos próprios participantes. Para partidas competitivas, o cálculo de dano e a validação dos turnos precisam migrar para um servidor confiável, por exemplo Firebase Cloud Functions.

Os Pokémon semanais continuam salvos no armazenamento local de cada navegador. Cada jogador monta seu time com os Pokémon salvos no próprio aparelho; o Firebase compartilha apenas a sala e a partida.
