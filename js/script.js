const pokemonName = document.querySelector('.pokemon_name');
const pokemonNumero = document.querySelector('.pokemon_numero');
const pokemonImage = document.querySelector('.pokemon_image');
const form = document.querySelector('.form');
const input = document.querySelector('.input_search');
const buttonPrev = document.querySelector('.btn-prev');
const buttonNext = document.querySelector('.btn-next');
const saveButton = document.querySelector('.save-button');
const savedList = document.querySelector('.saved-list');
const savedFeedback = document.querySelector('.saved-feedback');

let searchPokemon = 1;
let currentPokemon = null;
let isSavingPokemon = false;
const MAX_POKEMON = 1025;
const STORAGE_KEY = 'pokedex-pokemon-salvos';
const WEEKDAYS = [
    { day: 1, label: 'Segunda-feira' },
    { day: 2, label: 'Terça-feira' },
    { day: 3, label: 'Quarta-feira' },
    { day: 4, label: 'Quinta-feira' },
    { day: 5, label: 'Sexta-feira' },
    { day: 6, label: 'Sábado' },
];

const getWeekKey = () => {
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    const day = monday.getDay();
    monday.setDate(monday.getDate() + (day === 0 ? 1 : 1 - day));
    const year = monday.getFullYear();
    const month = String(monday.getMonth() + 1).padStart(2, '0');
    const date = String(monday.getDate()).padStart(2, '0');
    return `${year}-${month}-${date}`;
};

const createWeekState = () => ({ weekKey: getWeekKey(), slots: {} });
let weekState = createWeekState();

try {
    const storedWeek = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (storedWeek && storedWeek.weekKey === weekState.weekKey && storedWeek.slots) {
        weekState = storedWeek;
    }
} catch (error) {
    weekState = createWeekState();
}

// Buscar Pokémon na API
const fetchpokemon = async (pokemon) => {
    try {
        const APIResponse = await fetch(
            `https://pokeapi.co/api/v2/pokemon/${pokemon}`
        );

        if (APIResponse.status === 200) {
            const data = await APIResponse.json();
            return data;
        }

        return null;
    } catch (error) {
        return null;
    }
};

// Renderizar Pokémon na tela
const renderPokemon = async (pokemon) => {
    pokemonName.innerHTML = 'Loading....';

    const data = await fetchpokemon(pokemon);

    if (data) {
        currentPokemon = data;
        pokemonImage.style.display = 'block';

        pokemonName.innerHTML = data.name;
        pokemonNumero.innerHTML = data.id;

        pokemonImage.src =
            data.sprites.versions['generation-v']['black-white'].animated.front_default
            || data.sprites.front_default;

        searchPokemon = data.id;
    } else {
        currentPokemon = null;
        pokemonImage.style.display = 'none';
        pokemonName.innerHTML = 'digite direito >:/';
        pokemonNumero.innerHTML = '';
    }
};

const persistWeekState = () => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(weekState));
        window.dispatchEvent(new Event('saved-pokemon-updated'));
        return true;
    } catch (error) {
        return false;
    }
};

const resetWeekIfNeeded = () => {
    if (weekState.weekKey === getWeekKey()) return false;

    weekState = createWeekState();
    persistWeekState();
    return true;
};

const updateSaveButton = () => {
    const isSunday = new Date().getDay() === 0;
    saveButton.disabled = isSunday || isSavingPokemon;
    saveButton.title = isSunday
        ? 'O salvamento volta a ficar disponível na segunda-feira.'
        : 'Salvar um Pokémon no espaço de hoje.';
};

const renderSavedPokemons = () => {
    const wasReset = resetWeekIfNeeded();
    updateSaveButton();
    savedList.replaceChildren();

    WEEKDAYS.forEach(({ day, label }) => {
        const pokemon = weekState.slots[day];
        const card = document.createElement('article');
        card.className = `saved-card${pokemon ? ' has-pokemon' : ' is-empty'}`;

        const dayTitle = document.createElement('h3');
        dayTitle.className = 'saved-day';
        dayTitle.textContent = label;
        card.append(dayTitle);

        if (!pokemon) {
            const emptyMessage = document.createElement('p');
            emptyMessage.className = 'empty-saved';
            emptyMessage.textContent = 'Espaço disponível';
            card.append(emptyMessage);
            savedList.append(card);
            return;
        }

        const image = document.createElement('img');
        image.src = pokemon.image || '';
        image.alt = pokemon.name;
        image.loading = 'lazy';

        const info = document.createElement('div');
        info.className = 'saved-info';

        const title = document.createElement('h4');
        title.textContent = `#${pokemon.id} ${pokemon.name}`;

        const types = document.createElement('p');
        types.textContent = `Tipo: ${(pokemon.types || []).join(', ') || 'desconhecido'}`;

        const measurements = document.createElement('p');
        measurements.textContent = `Altura: ${pokemon.height} m · Peso: ${pokemon.weight} kg`;

        const clearButton = document.createElement('button');
        clearButton.className = 'remove-saved';
        clearButton.type = 'button';
        clearButton.textContent = 'Limpar dia';
        clearButton.setAttribute('aria-label', `Limpar o Pokémon salvo em ${label}`);
        clearButton.addEventListener('click', () => {
            delete weekState.slots[day];
            const didPersist = persistWeekState();
            renderSavedPokemons();
            savedFeedback.textContent = didPersist
                ? `${label} foi liberado.`
                : 'Não foi possível salvar a alteração neste navegador.';
        });

        info.append(title, types, measurements, clearButton);
        card.append(image, info);
        savedList.append(card);
    });

    if (wasReset) {
        savedFeedback.textContent = 'A nova semana começou: os seis espaços foram limpos.';
    } else if (new Date().getDay() === 0) {
        savedFeedback.textContent = 'Domingo: os espaços estão limpos. Novos salvamentos ficam disponíveis na segunda-feira.';
    }
};

const savePokemon = async () => {
    savedFeedback.textContent = '';
    resetWeekIfNeeded();

    if (new Date().getDay() === 0) {
        savedFeedback.textContent = 'A lista reinicia no domingo. Você poderá salvar novamente na segunda-feira.';
        updateSaveButton();
        return;
    }

    isSavingPokemon = true;
    updateSaveButton();

    try {
        const enteredPokemon = input.value.trim().toLowerCase();
        let pokemonToSave = currentPokemon;

        if (enteredPokemon) {
            let searchTerm = enteredPokemon;
            if (/^\d+$/.test(searchTerm)) {
                const number = Number(searchTerm);
                if (number > 0) searchTerm = ((number - 1) % MAX_POKEMON) + 1;
            }
            pokemonToSave = await fetchpokemon(searchTerm);
        }

        if (!pokemonToSave) {
            savedFeedback.textContent = 'Digite um número ou nome de Pokémon válido.';
            return;
        }

        const day = new Date().getDay();
        const previousPokemon = weekState.slots[day];
        weekState.slots[day] = {
            id: pokemonToSave.id,
            name: pokemonToSave.name,
            image: pokemonToSave.sprites.front_default,
            types: pokemonToSave.types.map(({ type }) => type.name),
            height: pokemonToSave.height / 10,
            weight: pokemonToSave.weight / 10,
        };

        const didPersist = persistWeekState();
        renderSavedPokemons();
        if (!didPersist) {
            savedFeedback.textContent = 'Não foi possível salvar neste navegador. Verifique o espaço disponível.';
        } else if (previousPokemon) {
            savedFeedback.textContent = `O espaço de hoje foi atualizado para ${pokemonToSave.name}.`;
        } else {
            savedFeedback.textContent = `${pokemonToSave.name} salvo para hoje!`;
        }
    } finally {
        isSavingPokemon = false;
        updateSaveButton();
    }
};

// Pesquisar Pokémon digitado
form.addEventListener('submit', (event) => {
    event.preventDefault();

    let pokemon = input.value.trim().toLowerCase();

    if (/^\d+$/.test(pokemon)) {
        pokemon = Number(pokemon);

        if (pokemon > 0) {
            pokemon = ((pokemon - 1) % MAX_POKEMON) + 1;
        }
    }

    renderPokemon(pokemon);

    input.value = '';
});

// Pokémon anterior
buttonPrev.addEventListener('click', () => {
    if (searchPokemon <= 1) {
        searchPokemon = MAX_POKEMON;
    } else {
        searchPokemon--;
    }

    renderPokemon(searchPokemon);
});

// Próximo Pokémon
buttonNext.addEventListener('click', () => {
    if (searchPokemon >= MAX_POKEMON) {
        searchPokemon = 1;
    } else {
        searchPokemon++;
    }

    renderPokemon(searchPokemon);
});

saveButton.addEventListener('click', savePokemon);

const checkForNewWeek = () => {
    if (resetWeekIfNeeded()) {
        renderSavedPokemons();
    }
};

document.addEventListener('visibilitychange', checkForNewWeek);
window.addEventListener('focus', checkForNewWeek);
window.setInterval(checkForNewWeek, 60 * 1000);

// Inicializar Pokédex
renderSavedPokemons();
renderPokemon(searchPokemon);
