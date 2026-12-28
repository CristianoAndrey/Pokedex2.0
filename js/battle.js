import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
    getDatabase,
    onValue,
    remove,
    ref,
    runTransaction,
    set,
    update,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import { firebaseConfig, firebaseConfigured } from './firebase-config.js';

const STORAGE_KEY = 'pokedex-pokemon-salvos';
const teamPicker = document.querySelector('.battle-team-picker');
const statusMessage = document.querySelector('.battle-status');
const createButton = document.querySelector('.create-room');
const joinButton = document.querySelector('.join-room');
const roomInput = document.querySelector('.room-code-input');
const nameInput = document.querySelector('#player-name');
const setupPanel = document.querySelector('.battle-setup');
const roomPanel = document.querySelector('.battle-room');
const roomCodeDisplay = document.querySelector('.room-code-display');
const scoreboard = document.querySelector('.battle-scoreboard');
const turnMessage = document.querySelector('.battle-turn');
const attackButton = document.querySelector('.attack-button');
const battleLog = document.querySelector('.battle-log');
const leaveButton = document.querySelector('.leave-room');
const copyCodeButton = document.querySelector('.copy-room-code');

let database;
let auth;
let userId;
let currentRoomCode;
let currentRole;
let stopRoomListener;
let isWorking = false;

const explainFirebaseError = (error, action) => {
    const code = error?.code || '';
    if (code.includes('PERMISSION_DENIED') || error?.message?.includes('Permission denied')) {
        return `O Firebase negou ${action}. No Console, publique database.rules.json em Realtime Database → Regras e confirme que Authentication → Sign-in method → Anonymous está habilitado.`;
    }
    return error?.message || `Não foi possível ${action}.`;
};

const mondayWeekKey = () => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    const weekday = date.getDay();
    date.setDate(date.getDate() + (weekday === 0 ? 1 : 1 - weekday));
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const loadSavedPokemon = () => {
    try {
        const week = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (week?.weekKey !== mondayWeekKey() || !week.slots) return [];
        return Object.values(week.slots).filter((pokemon) => pokemon && pokemon.id);
    } catch (error) {
        return [];
    }
};

const renderTeamPicker = () => {
    const savedPokemon = loadSavedPokemon();
    teamPicker.replaceChildren();

    if (savedPokemon.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'empty-saved';
        empty.textContent = 'Salve pelo menos um Pokémon da semana para montar seu time.';
        teamPicker.append(empty);
        createButton.disabled = true;
        joinButton.disabled = true;
        return;
    }

    savedPokemon.forEach((pokemon, index) => {
        const label = document.createElement('label');
        label.className = 'team-choice';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = 'battle-team';
        checkbox.value = String(pokemon.id);
        checkbox.dataset.index = String(index);
        checkbox.checked = true;
        checkbox.addEventListener('change', validateTeamSelection);

        const image = document.createElement('img');
        image.src = pokemon.image || '';
        image.alt = '';
        image.loading = 'lazy';

        const name = document.createElement('span');
        name.textContent = `#${pokemon.id} ${pokemon.name}`;

        label.append(checkbox, image, name);
        teamPicker.append(label);
    });

    validateTeamSelection();
};

const validateTeamSelection = () => {
    const checked = teamPicker.querySelectorAll('input[name="battle-team"]:checked');
    const tooMany = checked.length > 6;
    teamPicker.querySelectorAll('input[name="battle-team"]').forEach((checkbox) => {
        checkbox.disabled = !checkbox.checked && checked.length >= 6;
    });
    createButton.disabled = checked.length === 0 || tooMany || !firebaseConfigured || isWorking;
    joinButton.disabled = checked.length === 0 || tooMany || !firebaseConfigured || isWorking;
};

const setBusy = (busy) => {
    isWorking = busy;
    createButton.disabled = busy || !firebaseConfigured || teamPicker.querySelectorAll('input[name="battle-team"]:checked').length === 0;
    joinButton.disabled = busy || !firebaseConfigured || teamPicker.querySelectorAll('input[name="battle-team"]:checked').length === 0;
    roomInput.disabled = busy;
    nameInput.disabled = busy;
    if (busy) {
        statusMessage.textContent = 'Conectando…';
    }
};

const ensureSignedIn = async () => {
    if (!firebaseConfigured) {
        throw new Error('Configure o Firebase seguindo as instruções do README para ativar as batalhas online.');
    }

    if (!database) {
        const app = initializeApp(firebaseConfig);
        auth = getAuth(app);
        database = getDatabase(app);
    }

    if (!auth.currentUser) {
        await signInAnonymously(auth);
    }
    userId = auth.currentUser.uid;
};

const selectedSavedPokemon = () => {
    const savedPokemon = loadSavedPokemon();
    const selectedIndexes = [...teamPicker.querySelectorAll('input[name="battle-team"]:checked')]
        .map((checkbox) => Number(checkbox.dataset.index));
    return selectedIndexes.map((index) => savedPokemon[index]).filter(Boolean);
};

const getBattlePokemon = async (savedPokemon) => {
    const response = await fetch(`https://pokeapi.co/api/v2/pokemon/${savedPokemon.id}`);
    if (!response.ok) throw new Error(`Não foi possível carregar ${savedPokemon.name} da PokéAPI.`);

    const data = await response.json();
    const stat = (name) => data.stats.find((item) => item.stat.name === name)?.base_stat || 50;
    return {
        id: data.id,
        name: data.name,
        image: data.sprites.front_default || savedPokemon.image || '',
        types: data.types.map(({ type }) => type.name),
        maxHp: Math.max(30, stat('hp') * 2),
        hp: Math.max(30, stat('hp') * 2),
        attack: stat('attack'),
        defense: stat('defense'),
    };
};

const prepareTeam = async () => {
    const team = selectedSavedPokemon();
    if (team.length < 1 || team.length > 6) {
        throw new Error('Escolha entre 1 e 6 Pokémon para a batalha.');
    }
    return Promise.all(team.map(getBattlePokemon));
};

const makeRoomCode = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const randomValues = new Uint8Array(8);
    crypto.getRandomValues(randomValues);
    return [...randomValues].map((value) => alphabet[value % alphabet.length]).join('');
};

const showRoom = (code, role) => {
    currentRoomCode = code;
    currentRole = role;
    roomCodeDisplay.textContent = code;
    setupPanel.hidden = true;
    roomPanel.hidden = false;
    if (stopRoomListener) stopRoomListener();

    const roomReference = ref(database, `rooms/${code}`);
    stopRoomListener = onValue(roomReference, (snapshot) => {
        if (!snapshot.exists()) {
            statusMessage.textContent = 'A sala não existe mais.';
            leaveRoom();
            return;
        }
        renderRoom(snapshot.val());
    }, (error) => {
        statusMessage.textContent = explainFirebaseError(error, 'acompanhar a sala');
        statusMessage.classList.add('battle-error');
    });
};

const createRoom = async () => {
    setBusy(true);
    statusMessage.classList.remove('battle-error');
    try {
        await ensureSignedIn();
        const team = await prepareTeam();
        const code = makeRoomCode();
        const playerName = nameInput.value.trim().slice(0, 20) || 'Treinador';
        const room = {
            hostUid: userId,
            guestUid: null,
            status: 'waiting',
            turn: 'host',
            players: {
                host: { uid: userId, name: playerName, team, activeIndex: 0 },
                guest: null,
            },
            log: [`${playerName} criou a sala. Aguardando outro treinador…`],
            createdAt: Date.now(),
        };
        await set(ref(database, `rooms/${code}`), room);
        statusMessage.textContent = 'Sala criada. Envie o código para seu adversário!';
        showRoom(code, 'host');
    } catch (error) {
        statusMessage.textContent = explainFirebaseError(error, 'criar a sala');
        statusMessage.classList.add('battle-error');
    } finally {
        setBusy(false);
        validateTeamSelection();
    }
};

const joinRoom = async () => {
    const code = roomInput.value.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
        statusMessage.textContent = 'Digite um código de sala válido com 8 caracteres.';
        statusMessage.classList.add('battle-error');
        return;
    }

    setBusy(true);
    statusMessage.classList.remove('battle-error');
    try {
        await ensureSignedIn();
        const team = await prepareTeam();
        const playerName = nameInput.value.trim().slice(0, 20) || 'Treinador';
        // A atualização de convidado é validada pelas regras do Realtime Database.
        // O usuário só passa a ler o estado da sala depois de ocupar a vaga de convidado.
        await update(ref(database, `rooms/${code}`), {
            guestUid: userId,
            status: 'battle',
            turn: 'host',
            'players/guest': { uid: userId, name: playerName, team, activeIndex: 0 },
            log: [`${playerName} entrou na sala. A batalha começou!`],
        });
        statusMessage.textContent = 'Você entrou na batalha!';
        showRoom(code, 'guest');
    } catch (error) {
        statusMessage.textContent = error?.code?.includes('PERMISSION_DENIED')
            || error?.message?.includes('Permission denied')
            ? explainFirebaseError(error, 'entrar na sala')
            : `${explainFirebaseError(error, 'entrar na sala')} Confira se o código está correto e se a sala ainda aguarda um jogador.`;
        statusMessage.classList.add('battle-error');
    } finally {
        setBusy(false);
        validateTeamSelection();
    }
};

const addPlayerCard = (role, player, isMyTurn) => {
    const card = document.createElement('article');
    card.className = 'battle-player-card';

    const heading = document.createElement('h3');
    heading.textContent = `${player.name || 'Treinador'}${isMyTurn ? ' · sua vez' : ''}`;
    card.append(heading);

    const team = Array.isArray(player.team) ? player.team : [];
    const activeIndex = Number(player.activeIndex) || 0;
    const pokemon = team[activeIndex];

    if (!pokemon) {
        const waiting = document.createElement('p');
        waiting.textContent = team.length ? 'Time fora de combate.' : 'Aguardando Pokémon…';
        card.append(waiting);
        scoreboard.append(card);
        return;
    }

    const active = document.createElement('div');
    active.className = 'battle-active-pokemon';
    const image = document.createElement('img');
    image.src = pokemon.image || '';
    image.alt = pokemon.name;
    const name = document.createElement('p');
    name.textContent = `#${pokemon.id} ${pokemon.name}`;
    active.append(image, name);

    const hp = Math.max(0, Number(pokemon.hp) || 0);
    const maxHp = Math.max(1, Number(pokemon.maxHp) || 1);
    const percent = Math.min(100, Math.round((hp / maxHp) * 100));
    const track = document.createElement('div');
    track.className = 'hp-track';
    const fill = document.createElement('div');
    fill.className = `hp-fill${percent <= 25 ? ' critical' : percent <= 50 ? ' low' : ''}`;
    fill.style.width = `${percent}%`;
    track.append(fill);

    const label = document.createElement('span');
    label.className = 'hp-label';
    label.textContent = `HP ${hp} / ${maxHp} · ${(pokemon.types || []).join(', ')}`;
    card.append(active, track, label);
    scoreboard.append(card);
};

const renderRoom = (room) => {
    const myRole = room.hostUid === userId ? 'host' : room.guestUid === userId ? 'guest' : null;
    if (!myRole) {
        statusMessage.textContent = 'Esta sala pertence a outros jogadores.';
        statusMessage.classList.add('battle-error');
        leaveRoom();
        return;
    }
    currentRole = myRole;
    const players = room.players || {};
    const opponentRole = myRole === 'host' ? 'guest' : 'host';
    const myTurn = room.status === 'battle' && room.turn === myRole;

    scoreboard.replaceChildren();
    addPlayerCard(myRole, players[myRole] || { name: 'Você', team: [] }, myTurn);
    addPlayerCard(opponentRole, players[opponentRole] || { name: 'Adversário', team: [] }, false);

    if (room.status === 'waiting') {
        statusMessage.textContent = 'Sala aberta. Compartilhe o código acima e aguarde o outro jogador.';
        turnMessage.textContent = 'A batalha começa quando o adversário entrar.';
    } else if (room.status === 'finished') {
        statusMessage.textContent = room.winner === myRole ? 'Você venceu a batalha!' : 'Fim de batalha. Boa partida!';
        turnMessage.textContent = room.winner === myRole ? 'Vitória!' : 'O adversário venceu desta vez.';
    } else {
        statusMessage.textContent = 'Batalha em andamento — cada jogador ataca quando chegar sua vez.';
        turnMessage.textContent = myTurn ? 'Sua vez! Escolha Atacar.' : 'Aguardando a jogada do adversário…';
    }

    attackButton.disabled = !myTurn || isWorking;
    attackButton.textContent = myTurn ? 'Atacar' : 'Aguardando…';
    battleLog.replaceChildren();
    (room.log || []).slice(-12).forEach((entry) => {
        const item = document.createElement('li');
        item.textContent = entry;
        battleLog.append(item);
    });
};

const attack = async () => {
    if (!currentRoomCode || !currentRole || isWorking) return;
    isWorking = true;
    attackButton.disabled = true;
    const otherRole = currentRole === 'host' ? 'guest' : 'host';
    const roomReference = ref(database, `rooms/${currentRoomCode}`);

    try {
        const result = await runTransaction(roomReference, (room) => {
            if (!room || room.status !== 'battle' || room.turn !== currentRole) return;
            const attacker = room.players?.[currentRole];
            const defender = room.players?.[otherRole];
            const activeAttacker = attacker?.team?.[attacker.activeIndex];
            let activeDefender = defender?.team?.[defender.activeIndex];
            if (!activeAttacker || !activeDefender || activeAttacker.hp <= 0 || activeDefender.hp <= 0) return;

            const damage = Math.max(8, Math.round(activeAttacker.attack * 0.6 - activeDefender.defense * 0.25));
            activeDefender.hp = Math.max(0, activeDefender.hp - damage);
            const log = Array.isArray(room.log) ? room.log : [];
            log.push(`${activeAttacker.name} causou ${damage} de dano em ${activeDefender.name}.`);

            if (activeDefender.hp === 0) {
                log.push(`${activeDefender.name} ficou fora de combate!`);
                defender.activeIndex += 1;
                while (defender.activeIndex < defender.team.length && defender.team[defender.activeIndex].hp <= 0) {
                    defender.activeIndex += 1;
                }

                if (defender.activeIndex >= defender.team.length) {
                    room.status = 'finished';
                    room.winner = currentRole;
                    log.push(`${attacker.name} venceu a batalha!`);
                }
            }

            if (room.status !== 'finished') room.turn = otherRole;
            room.log = log.slice(-20);
            return room;
        }, { applyLocally: false });

        if (!result.committed) {
            statusMessage.textContent = 'A jogada não foi aplicada. Aguarde a sua vez e tente novamente.';
        }
    } catch (error) {
        statusMessage.textContent = `Erro ao atacar: ${error.message}`;
        statusMessage.classList.add('battle-error');
    } finally {
        isWorking = false;
        if (currentRoomCode) {
            // A próxima atualização do banco habilita o botão somente para quem tem a vez.
            attackButton.disabled = true;
        }
    }
};

const leaveRoom = () => {
    if (stopRoomListener) {
        stopRoomListener();
        stopRoomListener = null;
    }
    currentRoomCode = null;
    currentRole = null;
    roomPanel.hidden = true;
    setupPanel.hidden = false;
    scoreboard.replaceChildren();
    battleLog.replaceChildren();
    turnMessage.textContent = '';
    attackButton.disabled = true;
    statusMessage.classList.remove('battle-error');
    statusMessage.textContent = firebaseConfigured
        ? 'Escolha seu time e crie uma sala ou entre com um código.'
        : 'Para ativar as batalhas, configure o Firebase seguindo as instruções do README.';
    validateTeamSelection();
};

const exitRoom = async () => {
    const code = currentRoomCode;
    const role = currentRole;
    if (stopRoomListener) {
        stopRoomListener();
        stopRoomListener = null;
    }

    try {
        if (code && role === 'host') {
            await remove(ref(database, `rooms/${code}`));
        } else if (code && role === 'guest') {
            await update(ref(database, `rooms/${code}`), {
                guestUid: null,
                status: 'waiting',
                turn: 'host',
                'players/guest': null,
                winner: null,
                log: ['O adversário saiu. A sala está aguardando outro jogador.'],
            });
        }
    } catch (error) {
        statusMessage.textContent = `Não foi possível encerrar a sala: ${error.message}`;
        statusMessage.classList.add('battle-error');
    }
    leaveRoom();
};

createButton.addEventListener('click', createRoom);
joinButton.addEventListener('click', joinRoom);
attackButton.addEventListener('click', attack);
leaveButton.addEventListener('click', exitRoom);
copyCodeButton.addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(currentRoomCode || '');
        statusMessage.textContent = 'Código copiado! Envie para seu adversário.';
    } catch (error) {
        statusMessage.textContent = `Copie o código da sala: ${currentRoomCode || ''}`;
    }
});
roomInput.addEventListener('input', () => {
    roomInput.value = roomInput.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 8);
});
window.addEventListener('saved-pokemon-updated', renderTeamPicker);

renderTeamPicker();
if (firebaseConfigured) {
    statusMessage.textContent = 'Escolha seu time e crie uma sala ou entre com um código.';
} else {
    statusMessage.textContent = 'Para ativar as batalhas, configure o Firebase seguindo as instruções do README.';
    createButton.disabled = true;
    joinButton.disabled = true;
}
