// Бесплатный API курсов валют (не требует ключа)
const API_URL = 'https://open.er-api.com/v6/latest/USD';

export async function fetchExchangeRates() {
    try {
        const response = await fetch(API_URL);
        if (!response.ok) {
            throw new Error(`HTTP ошибка: ${response.status}`);
        }
        const data = await response.json();
        // Возвращаем объект с курсами относительно RUB для удобства
        // Если 1 USD = 90 RUB, то курс USD = 90, EUR = 98 и т.д.
        const rubRate = data.rates.RUB;
        return {
            RUB: 1,
            USD: rubRate / data.rates.USD,
            EUR: rubRate / data.rates.EUR
        };
    } catch (error) {
        console.error('Ошибка получения курсов валют:', error);
        throw error;
    }
}
