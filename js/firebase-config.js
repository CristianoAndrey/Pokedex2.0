// Configuração do app Web fornecida para o projeto pokedex-f800d.
// Este arquivo será público no GitHub Pages: nunca coloque senhas ou chaves privadas aqui.
export const firebaseConfig = {
    apiKey: 'AIzaSyB5Chwwnb8npl_BvE4J_qFVIQ--xYs8omc',
    authDomain: 'pokedex-f800d.firebaseapp.com',
    // Copie a URL do Realtime Database em Firebase Console > Realtime Database.
    // Ela depende da região do banco criado.
    databaseURL: 'https://pokedex-f800d-default-rtdb.firebaseio.com',
    projectId: 'pokedex-f800d',
    storageBucket: 'pokedex-f800d.firebasestorage.app',
    messagingSenderId: '329404892344',
    appId: '1:329404892344:web:d01f945ddc3e5ab8c1204d',
    measurementId: 'G-TMJ2E7773E',
};

export const firebaseConfigured = Object.values(firebaseConfig).every(
    (value) => value && !value.includes('COLE_AQUI')
);
