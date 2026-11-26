const form = document.querySelector('#product-form');
const nameField = document.querySelector('#name');
const price = document.querySelector('#price');
const save = document.querySelector('#save');
const cancel = document.querySelector('#cancel');
const products = document.querySelector('#products');
const empty = document.querySelector('#empty');
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
const status = document.querySelector('#status');
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const pageSize = 10;
let offset = 0;
let editingId = null;

async function request(path, method = 'GET', data) {
  const options = { method };
  if (data) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function clearForm() {
  editingId = null;
  form.reset();
  document.querySelector('#form-title').textContent = 'Novo produto';
  save.textContent = 'Cadastrar';
  cancel.hidden = true;
}

function action(label, callback) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', () => run(callback, button));
  return button;
}

function renderProduct(product) {
  const row = document.createElement('li');
  const name = document.createElement('strong');
  const amount = document.createElement('span');
  const actions = document.createElement('div');
  actions.className = 'actions';

  // O nome pode conter sinais de HTML. textContent o exibe como texto.
  name.textContent = product.name;
  amount.textContent = currency.format(product.priceCents / 100);
  actions.append(action('Editar', async () => {
    const selected = await request(`/api/products/${product.id}`);
    editingId = selected.id;
    nameField.value = selected.name;
    price.value = (selected.priceCents / 100).toFixed(2).replace('.', ',');
    document.querySelector('#form-title').textContent = 'Editar produto';
    save.textContent = 'Salvar alterações';
    cancel.hidden = false;
    nameField.focus();
  }), action('Excluir', async () => {
    if (!window.confirm(`Excluir "${product.name}"?`)) return;
    await request(`/api/products/${product.id}`, 'DELETE');
    if (editingId === product.id) clearForm();
    status.textContent = 'Produto excluído.';
    await loadPage(offset);
  }));
  row.append(name, amount, actions);
  return row;
}

async function loadPage(target) {
  let rows = await request(`/api/products?limit=${pageSize + 1}&offset=${target}`);
  if (!rows.length && target > 0) {
    target -= pageSize;
    rows = await request(`/api/products?limit=${pageSize + 1}&offset=${target}`);
  }

  offset = target;
  products.replaceChildren(...rows.slice(0, pageSize).map(renderProduct));
  empty.hidden = rows.length > 0;
  previous.disabled = offset === 0;
  next.disabled = rows.length <= pageSize;
  document.querySelector('#page').textContent = `Página ${offset / pageSize + 1}`;
}

let busy = false;
async function run(callback, button) {
  if (busy) return;
  busy = true;
  status.textContent = '';
  if (button) button.disabled = true;
  try {
    await callback();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    if (button === save || (button && button !== previous && button !== next)) button.disabled = false;
    busy = false;
  }
}

cancel.addEventListener('click', clearForm);
previous.addEventListener('click', () => run(() => loadPage(offset - pageSize)));
next.addEventListener('click', () => run(() => loadPage(offset + pageSize)));

form.addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const amount = /^(\d{1,7})(?:[,.](\d{1,2}))?$/u.exec(price.value.trim());
    if (!amount) throw new Error('Informe um preço como 49,90.');
    const data = {
      name: nameField.value,
      priceCents: Number(amount[1]) * 100 + Number((amount[2] ?? '').padEnd(2, '0'))
    };
    const id = editingId;
    await request(id ? `/api/products/${id}` : '/api/products', id ? 'PUT' : 'POST', data);
    clearForm();
    status.textContent = id ? 'Produto atualizado.' : 'Produto cadastrado.';
    await loadPage(offset);
  }, save);
});

run(() => loadPage(0));
