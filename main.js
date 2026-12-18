import { fetchExchangeRates } from './api.js';
import { saveTransactions, loadTransactions } from './storage.js';

let transactions = [];
let exchangeRates = { RUB: 1, USD: 90, EUR: 98 };

// DOM-элементы
const form = document.getElementById('transaction-form');
const typeSelect = document.getElementById('type-select');
const descInput = document.getElementById('desc-input');
const amountInput = document.getElementById('amount-input');
const currencySelect = document.getElementById('currency-select');
const messageEl = document.getElementById('message');
const listEl = document.getElementById('transactions-list');
const counterEl = document.getElementById('tx-counter');
const emptyPlaceholder = document.getElementById('empty-placeholder');
const totalBalanceEl = document.getElementById('total-balance');
const rateInfoEl = document.getElementById('rate-info');
const searchInput = document.getElementById('search-input');
const typeFilter = document.getElementById('type-filter');
const sortSelect = document.getElementById('sort-select'); // <-- новый элемент

// --- Вспомогательные функции ---

function showMessage(text, type) {
    messageEl.textContent = text;
    messageEl.className = `message visible ${type}`;
    setTimeout(() => { 
        messageEl.textContent = ''; 
        messageEl.className = 'message'; 
    }, 3000);
}

function debounce(func, delay) {
    let timeoutId;
    return (...args) => {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func.apply(this, args), delay);
    };
}

function convertToRub(amount, currency) {
    return amount * (exchangeRates[currency] || 1);
}

function formatCurrency(amount, currency) {
    const symbols = { RUB: '₽', USD: '$', EUR: '€' };
    return `${amount.toFixed(2)} ${symbols[currency] || currency}`;
}

// Функция форматирования даты из timestamp
function formatDate(timestamp) {
    return new Date(timestamp).toLocaleDateString('ru-RU');
}

// --- Сортировка ---

function sortTransactions(list, sortType) {
    // Если выбрана опция "Без сортировки", возвращаем массив как есть
    if (sortType === 'none') {
        return list;
    }
    
    // Создаём копию массива, чтобы не мутировать оригинал
    const sorted = [...list];
    
    switch (sortType) {
        case 'date-desc':
            sorted.sort((a, b) => b.timestamp - a.timestamp);
            break;
        case 'date-asc':
            sorted.sort((a, b) => a.timestamp - b.timestamp);
            break;
        case 'amount-desc':
            sorted.sort((a, b) => b.amount - a.amount);
            break;
        case 'amount-asc':
            sorted.sort((a, b) => a.amount - b.amount);
            break;
        case 'desc-asc':
            sorted.sort((a, b) => a.desc.localeCompare(b.desc, 'ru'));
            break;
        case 'desc-desc':
            sorted.sort((a, b) => b.desc.localeCompare(a.desc, 'ru'));
            break;
        default:
            sorted.sort((a, b) => b.timestamp - a.timestamp);
    }
    
    return sorted;
}

// --- Инициализация ---

async function init() {
    transactions = loadTransactions();
    
    // Обратная совместимость: если у старых транзакций нет timestamp, добавляем его
    let needsSave = false;
    transactions.forEach(tx => {
        if (!tx.timestamp) {
            tx.timestamp = tx.date 
                ? new Date(tx.date.split('.').reverse().join('-')).getTime() 
                : Date.now();
            needsSave = true;
        }
    });
    if (needsSave) saveTransactions(transactions);
    
    try {
        rateInfoEl.textContent = 'Обновление курсов валют...';
        exchangeRates = await fetchExchangeRates();
        rateInfoEl.textContent = `Актуальные курсы: 1 USD = ${exchangeRates.USD.toFixed(2)} ₽, 1 EUR = ${exchangeRates.EUR.toFixed(2)} ₽`;
    } catch (error) {
        rateInfoEl.textContent = 'Не удалось загрузить актуальные курсы. Используются резервные значения.';
        showMessage('Ошибка сети при загрузке курсов валют.', 'error');
    }
    
    render();
}

// --- Рендеринг с фильтрацией и сортировкой ---

function render() {
    const filterType = typeFilter.value;
    const sortType = sortSelect.value;
    const searchText = searchInput.value.trim().toLowerCase();
    
    listEl.innerHTML = '';
    
    // 1. Фильтрация
    const filtered = transactions.filter(tx => {
        const matchesType = filterType === 'all' || tx.type === filterType;
        const matchesSearch = tx.desc.toLowerCase().includes(searchText);
        return matchesType && matchesSearch;
    });
    
    // 2. Сортировка отфильтрованного списка
    const sorted = sortTransactions(filtered, sortType);

    counterEl.textContent = sorted.length;
    emptyPlaceholder.style.display = sorted.length === 0 ? 'block' : 'none';

    // Баланс всегда считается по ВСЕМ операциям (не зависит от фильтров)
    let totalRub = 0;
    transactions.forEach(tx => {
        totalRub += tx.type === 'income' 
            ? convertToRub(tx.amount, tx.currency) 
            : -convertToRub(tx.amount, tx.currency);
    });

    // 3. Отрисовка отсортированного списка
    sorted.forEach((tx) => {
        const item = document.createElement('div');
        item.className = `tx-item ${tx.type}`;
        
        // Информация о транзакции
        const infoDiv = document.createElement('div');
        infoDiv.className = 'tx-info';
        
        const descSpan = document.createElement('span');
        descSpan.className = 'tx-desc';
        descSpan.textContent = tx.desc;
        
        const metaSpan = document.createElement('span');
        metaSpan.className = 'tx-meta';
        
        // Дата
        const dateSpan = document.createElement('span');
        dateSpan.textContent = formatDate(tx.timestamp);
        
        // Бейдж валюты с цветом
        const currencyBadge = document.createElement('span');
        currencyBadge.className = `currency-badge ${tx.currency}`;
        currencyBadge.textContent = tx.currency;

        metaSpan.append(dateSpan, currencyBadge);
        infoDiv.append(descSpan, metaSpan);

        // Сумма
        const amountSpan = document.createElement('span');
        amountSpan.className = `tx-amount ${tx.type}`;
        const sign = tx.type === 'income' ? '+' : '-';
        amountSpan.textContent = `${sign} ${formatCurrency(tx.amount, tx.currency)}`;

        // Кнопка удаления
        const delBtn = document.createElement('button');
        delBtn.className = 'btn btn-danger';
        delBtn.textContent = 'Удалить';
        delBtn.addEventListener('click', () => deleteTransaction(tx.id));

        item.append(infoDiv, amountSpan, delBtn);
        listEl.appendChild(item);
    });

    totalBalanceEl.textContent = totalRub.toFixed(2);
}

function deleteTransaction(id) {
    transactions = transactions.filter(tx => tx.id !== id);
    saveTransactions(transactions);
    render();
    showMessage('Операция успешно удалена', 'success');
}

// --- Обработчики событий ---

form.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const type = typeSelect.value;
    const desc = descInput.value.trim();
    const amount = parseFloat(amountInput.value);
    const currency = currencySelect.value;

    if (desc.length < 2 || desc.length > 50) {
        showMessage('Описание должно содержать от 2 до 50 символов.', 'error');
        return;
    }
    if (isNaN(amount) || amount <= 0) {
        showMessage('Сумма должна быть больше нуля.', 'error');
        return;
    }

    const newTx = {
        id: Date.now().toString(),
        timestamp: Date.now(), // <-- сохраняем timestamp для сортировки
        type,
        desc,
        amount,
        currency,
        date: new Date().toLocaleDateString('ru-RU') // <-- оставляем для совместимости
    };

    transactions.push(newTx);
    saveTransactions(transactions);
    render();
    
    form.reset();
    showMessage('Операция успешно добавлена', 'success');
});

// Debounce для поиска
searchInput.addEventListener('input', debounce(() => {
    render();
}, 300));

// Мгновенная реакция на фильтры и сортировку
typeFilter.addEventListener('change', () => render());
sortSelect.addEventListener('change', () => render());

init();
