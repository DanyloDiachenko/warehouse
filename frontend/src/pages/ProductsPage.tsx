import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Edit3, Layers, MinusCircle, Plus, Search, X } from 'lucide-react';
import { extractErrorMessage } from '../api/client';
import { inventoryApi } from '../api/endpoints';
import { MovementTypeBadge } from '../components/StatusBadge';
import { useWebSocket } from '../hooks/useWebSocket';
import type { Category, Product, StockMovement } from '../types';

export function ProductsPage() {
  const [tab, setTab] = useState<'products' | 'categories' | 'movements'>('products');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [archivedFilter, setArchivedFilter] = useState('false');
  const [movementTypeFilter, setMovementTypeFilter] = useState('');
  const [movementFrom, setMovementFrom] = useState('');
  const [movementTo, setMovementTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: 0,
    min_stock: 0,
  });

  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [writeOffTarget, setWriteOffTarget] = useState<Product | null>(null);
  const [writeOffQty, setWriteOffQty] = useState(1);
  const [writeOffReason, setWriteOffReason] = useState('');

  const [categoryName, setCategoryName] = useState('');
  const [categoryDesc, setCategoryDesc] = useState('');

  const loadCategories = useCallback(async () => {
    try {
      const res = await inventoryApi.listCategories();
      setCategories(res.data.results);
    } catch {
      // Ignore
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await inventoryApi.listProducts({
        search: search || undefined,
        category: catFilter || undefined,
        is_archived: archivedFilter || undefined,
        page,
      });
      setProducts(res.data.results);
      setTotalCount(res.data.count);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, catFilter, archivedFilter, page]);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await inventoryApi.listMovements({
        page,
        type: movementTypeFilter || undefined,
        from: movementFrom || undefined,
        to: movementTo ? `${movementTo}T23:59:59` : undefined,
      });
      setMovements(res.data.results);
      setTotalCount(res.data.count);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, movementTypeFilter, movementFrom, movementTo]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (tab === 'products') loadProducts();
    if (tab === 'movements') loadMovements();
  }, [tab, loadProducts, loadMovements]);

  useWebSocket('inventory', tab === 'products', () => {
    loadProducts();
  });

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProductForm({
      name: '',
      sku: '',
      barcode: '',
      category: categories[0]?.id ?? 0,
      min_stock: 5,
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setProductForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      min_stock: p.min_stock,
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      if (editingProduct) {
        await inventoryApi.updateProduct(editingProduct.id, productForm);
        setMessage('Товар оновлено.');
      } else {
        await inventoryApi.createProduct(productForm);
        setMessage('Товар створено.');
      }
      setProductModalOpen(false);
      await loadProducts();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleArchiveProduct = async (p: Product) => {
    setError(null);
    setMessage(null);
    try {
      await inventoryApi.archiveProduct(p.id);
      setMessage(`Товар «${p.name}» архівовано/видалено.`);
      await loadProducts();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const openBatches = async (p: Product) => {
    try {
      const res = await inventoryApi.getProduct(p.id);
      setDetailProduct(res.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleWriteOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!writeOffTarget) return;
    setError(null);
    setMessage(null);
    try {
      await inventoryApi.writeOffStock({
        product_id: writeOffTarget.id,
        quantity: writeOffQty,
        reason: writeOffReason,
      });
      setMessage(`Списано ${writeOffQty} шт. товару «${writeOffTarget.name}».`);
      setWriteOffTarget(null);
      setWriteOffReason('');
      setWriteOffQty(1);
      await loadProducts();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await inventoryApi.createCategory({ name: categoryName, description: categoryDesc });
      setCategoryName('');
      setCategoryDesc('');
      await loadCategories();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDeleteCategory = async (id: number) => {
    setError(null);
    try {
      await inventoryApi.deleteCategory(id);
      await loadCategories();
    } catch (err) {
      setError(extractErrorMessage(err, 'Неможливо видалити категорію з товарами.'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Товари та склад</h1>
        {tab === 'products' && (
          <button
            type="button"
            onClick={openCreateProduct}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1d4b8f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173d75]"
          >
            <Plus className="h-4 w-4" />
            Додати товар
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        {[
          { key: 'products', label: 'Товари' },
          { key: 'categories', label: 'Категорії' },
          { key: 'movements', label: 'Історія рухів' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setPage(1);
              setTab(item.key as 'products' | 'categories' | 'movements');
            }}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition ${
              tab === item.key
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {tab === 'products' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Пошук за назвою, SKU або штрих-кодом..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => {
                setPage(1);
                setCatFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Усі категорії</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={archivedFilter}
              onChange={(e) => {
                setPage(1);
                setArchivedFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="false">Активні</option>
              <option value="true">Архівні</option>
              <option value="">Усі</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Назва</th>
                  <th className="px-4 py-3 font-semibold">SKU / Штрих-код</th>
                  <th className="px-4 py-3 font-semibold">Категорія</th>
                  <th className="px-4 py-3 font-semibold">Залишок</th>
                  <th className="px-4 py-3 font-semibold">Мін.</th>
                  <th className="px-4 py-3 font-semibold">Дії</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Завантаження...
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Товарів не знайдено
                    </td>
                  </tr>
                ) : (
                  products.map((p) => {
                    const avail = p.total_available ?? 0;
                    const isCritical = avail <= 0 || (p.min_stock > 0 && avail < p.min_stock);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {p.name}
                          {p.is_archived && (
                            <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
                              Архів
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <div>{p.sku}</div>
                          {p.barcode && <div className="text-xs text-slate-400">{p.barcode}</div>}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{p.category_name}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              isCritical ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {avail} шт.
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{p.min_stock}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => openBatches(p)}
                              title="Партії FIFO"
                              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <Layers className="h-3.5 w-3.5" />
                              Партії
                            </button>
                            {!p.is_archived && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setWriteOffTarget(p);
                                    setWriteOffQty(1);
                                    setWriteOffReason('');
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-amber-500 px-2.5 py-1 text-xs text-amber-700 hover:bg-amber-50"
                                >
                                  <MinusCircle className="h-3.5 w-3.5" />
                                  Списати
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditProduct(p)}
                                  className="inline-flex items-center gap-1 rounded border border-blue-600 px-2.5 py-1 text-xs text-blue-700 hover:bg-blue-50"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  Змінити
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleArchiveProduct(p)}
                                  className="inline-flex items-center gap-1 rounded border border-rose-600 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-50"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                  Архів
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Всього: {totalCount}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
              >
                Назад
              </button>
              <button
                type="button"
                disabled={page * 25 >= totalCount}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
              >
                Далі
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form
            onSubmit={handleCreateCategory}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3 h-fit"
          >
            <h2 className="text-base font-semibold text-slate-800">Нова категорія</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Назва</label>
              <input
                type="text"
                required
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Опис</label>
              <input
                type="text"
                value={categoryDesc}
                onChange={(e) => setCategoryDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#1d4b8f] py-2 text-sm font-semibold text-white hover:bg-[#173d75]"
            >
              Додати категорію
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Назва</th>
                  <th className="px-4 py-2.5 font-semibold">Опис</th>
                  <th className="px-4 py-2.5 font-semibold">Дії</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-medium">{c.name}</td>
                    <td className="px-4 py-2.5 text-slate-500">{c.description || '—'}</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(c.id)}
                        className="rounded border border-rose-500 px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50"
                      >
                        Видалити
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={movementTypeFilter}
              onChange={(e) => {
                setPage(1);
                setMovementTypeFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Усі типи рухів</option>
              <option value="receipt">Приймання (надходження)</option>
              <option value="reservation">Резервування</option>
              <option value="shipment">Відвантаження</option>
              <option value="write_off">Списання</option>
              <option value="cancellation">Скасування</option>
            </select>
            <input
              type="date"
              value={movementFrom}
              onChange={(e) => {
                setPage(1);
                setMovementFrom(e.target.value);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={movementTo}
              onChange={(e) => {
                setPage(1);
                setMovementTo(e.target.value);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Дата</th>
                  <th className="px-4 py-3 font-semibold">Товар</th>
                  <th className="px-4 py-3 font-semibold">Тип</th>
                  <th className="px-4 py-3 font-semibold">Кількість</th>
                  <th className="px-4 py-3 font-semibold">Користувач</th>
                  <th className="px-4 py-3 font-semibold">Причина</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Завантаження...
                    </td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Записів руху не знайдено
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                        {new Date(m.created_at).toLocaleString('uk-UA')}
                      </td>
                      <td className="px-4 py-2.5 font-medium">{m.product_name}</td>
                      <td className="px-4 py-2.5">
                        <MovementTypeBadge type={m.movement_type} />
                      </td>
                      <td className="px-4 py-2.5 font-semibold">{m.quantity}</td>
                      <td className="px-4 py-2.5 text-slate-600">{m.username ?? '—'}</td>
                      <td className="px-4 py-2.5 text-slate-500">{m.reason || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Всього: {totalCount}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
              >
                Назад
              </button>
              <button
                type="button"
                disabled={page * 25 >= totalCount}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
              >
                Далі
              </button>
            </div>
          </div>
        </div>
      )}

      {productModalOpen && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingProduct ? 'Редагувати товар' : 'Новий товар'}
              </h2>
              <button type="button" onClick={() => setProductModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveProduct} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Назва</label>
                <input
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SKU</label>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Штрих-код</label>
                  <input
                    type="text"
                    value={productForm.barcode}
                    onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Категорія</label>
                  <select
                    required
                    value={productForm.category}
                    onChange={(e) =>
                      setProductForm({ ...productForm, category: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Мін. залишок</label>
                  <input
                    type="number"
                    min={0}
                    value={productForm.min_stock}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        min_stock: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#1d4b8f] px-4 py-2 text-sm font-semibold text-white"
                >
                  Зберегти
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailProduct && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{detailProduct.name}</h2>
                <p className="text-xs text-slate-500">Партії товару (порядок FIFO — найстаріші перші)</p>
              </div>
              <button type="button" onClick={() => setDetailProduct(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600">
                    <th className="px-3 py-2">Партія</th>
                    <th className="px-3 py-2">Надійшла</th>
                    <th className="px-3 py-2">Доступно / Прийнято</th>
                    <th className="px-3 py-2">Прийняв</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(detailProduct.batches ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                        Партій ще немає
                      </td>
                    </tr>
                  ) : (
                    detailProduct.batches?.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-medium">#{b.id}</td>
                        <td className="px-3 py-2">
                          {new Date(b.received_at).toLocaleString('uk-UA')}
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {b.quantity_available} / {b.quantity_received}
                        </td>
                        <td className="px-3 py-2">{b.received_by_username ?? '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {writeOffTarget && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900 mb-1">Списання товару</h2>
            <p className="text-xs text-slate-500 mb-4">{writeOffTarget.name}</p>
            <form onSubmit={handleWriteOff} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Кількість</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={writeOffQty}
                  onChange={(e) => setWriteOffQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Причина списання</label>
                <textarea
                  required
                  rows={2}
                  value={writeOffReason}
                  onChange={(e) => setWriteOffReason(e.target.value)}
                  placeholder="Напр.: пошкодження при зберіганні"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWriteOffTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  Списати
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
