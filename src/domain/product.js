export class InvalidProduct extends Error {}

export function productDetails(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new InvalidProduct('Envie um objeto JSON.');
  }

  if (Object.keys(input).some(key => !['name', 'priceCents'].includes(key))) {
    throw new InvalidProduct('Os campos aceitos são name e priceCents.');
  }

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 100 || /[\u0000-\u001f\u007f]/u.test(name)) {
    throw new InvalidProduct('Informe um nome válido entre 1 e 100 caracteres.');
  }

  const { priceCents } = input;
  if (!Number.isSafeInteger(priceCents) || priceCents < 0 || priceCents > 100_000_000) {
    throw new InvalidProduct('Informe um preço inteiro entre 0 e 100.000.000 centavos.');
  }

  return { name, priceCents };
}
