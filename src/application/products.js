import { productDetails } from '../domain/product.js';

export class ProductNotFound extends Error {}

/**
 * Porta de persistência injetada na aplicação.
 * @typedef {object} ProductRepository
 * @property {function({name: string, priceCents: number}): object} create
 * @property {function(number, number): object[]} list
 * @property {function(string): (object|undefined)} find
 * @property {function(string, {name: string, priceCents: number}): (object|undefined)} update
 * @property {function(string): boolean} remove
 */

/** @param {ProductRepository} repository */
export function productUseCases(repository) {
  return {
    create(input) {
      return repository.create(productDetails(input));
    },
    list({ limit, offset }) {
      return repository.list(limit, offset);
    },
    find(id) {
      const product = repository.find(id);
      if (!product) throw new ProductNotFound('Produto não encontrado.');
      return product;
    },
    update(id, input) {
      const product = repository.update(id, productDetails(input));
      if (!product) throw new ProductNotFound('Produto não encontrado.');
      return product;
    },
    remove(id) {
      if (!repository.remove(id)) throw new ProductNotFound('Produto não encontrado.');
    }
  };
}
