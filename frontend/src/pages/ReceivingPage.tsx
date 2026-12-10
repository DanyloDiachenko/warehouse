import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Camera, CheckCircle2, Minus, Package, Plus, Search, X } from 'lucide-react';
import { extractErrorMessage } from '../api/client';
import { inventoryApi } from '../api/endpoints';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { useAuth } from '../context/AuthContext';
import type { Category, Product } from '../types';

export function ReceivingPage() {
  const { user } = useAuth();
  const isManager = user?.role === 'manager';
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [product, setProduct] = useState<Product | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newProduct, setNewProduct] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: 0,
    min_stock: 0,
  });

  useEffect(() => {
    if (!isManager) return;
    inventoryApi.listCategories().then((res) => {
      setCategories(res.data.results);
      if (res.data.results.length > 0) {
        setNewProduct((prev) => ({ ...prev, category: res.data.results[0].id }));
      }
    }).catch(() => {});
  }, [isManager]);

  const lookupCode = useCallback(async (raw: string) => {
    let code = raw.trim();
    if (!code) return;
    const urlMatch = code.match(/\/product\/([^/?#]+)/);
    if (urlMatch) code = decodeURIComponent(urlMatch[1]);
    setError(null);
    setSuccess(null);
    setNotFoundCode(null);
    setSearching(true);
    try {
      const res = await inventoryApi.lookupBarcode(code);
      setProduct(res.data);
      setQuantity(1);
    } catch {
      try {
        const listRes = await inventoryApi.listProducts({ search: code, is_archived: 'false' });
        const exact = listRes.data.results.find(
          (p) => p.sku.toLowerCase() === code.toLowerCase() || p.barcode === code,
        );
        const match = exact ?? listRes.data.results[0];
        if (match) {
          setProduct(match);
          setQuantity(1);
        } else {
          setProduct(null);
          setNotFoundCode(code);
        }
      } catch (err) {
        setError(extractErrorMessage(err));
      }
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    const sku = searchParams.get('sku');
    if (sku) {
      setQuery(sku);
      lookupCode(sku);
      setSearchParams({}, { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    lookupCode(query);
  };

  const handleScanDetected = useCallback(
    (code: string) => {
      setScannerOpen(false);
      setQuery(code);
      lookupCode(code);
    },
    [lookupCode],
  );

  const handleReceive = async () => {
    if (!product) return;
    if (quantity < 1) {
      setError('Кількість повинна бути більшою за 0.');
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await inventoryApi.receiveStock({ product_id: product.id, quantity });
      setSuccess(`Товар «${product.name}» (+${quantity} шт.) успішно прийнято.`);
      const updated = await inventoryApi.getProduct(product.id);
      setProduct(updated.data);
      setQuantity(1);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const created = await inventoryApi.createProduct(newProduct);
      setCreateOpen(false);
      setNotFoundCode(null);
      setProduct(created.data);
      setQuantity(1);
      setSuccess(`Картку товару «${created.data.name}» створено.`);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Приймання товару</h1>

      <form onSubmit={handleSearchSubmit} className="relative">
        <Search className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Введіть артикул або штрих-код..."
          className="w-full rounded-xl border border-slate-300 bg-white pl-11 pr-20 py-3 text-sm shadow-sm focus:border-blue-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={searching || !query.trim()}
          className="absolute right-2 top-2 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-40"
        >
          Знайти
        </button>
      </form>

      <button
        type="button"
        onClick={() => setScannerOpen(true)}
        className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl bg-[#1d4b8f] py-5 text-white shadow-md hover:bg-[#173d75] active:scale-[0.99] transition"
      >
        <Camera className="h-9 w-9" />
        <span className="text-base font-semibold">Сканувати штрих-код/QR</span>
      </button>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {notFoundCode && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
          <div className="text-sm font-medium text-amber-900">
            Товар із кодом «{notFoundCode}» не знайдено в довіднику.
          </div>
          {isManager ? (
            <button
              type="button"
              onClick={() => {
                setNewProduct((prev) => ({ ...prev, barcode: notFoundCode, sku: notFoundCode }));
                setCreateOpen(true);
              }}
              className="w-full rounded-lg bg-amber-600 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Створити картку товару
            </button>
          ) : (
            <p className="text-xs text-amber-800">
              Зверніться до менеджера для додавання нового товару в довідник.
            </p>
          )}
        </div>
      )}

      {product && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
              <Package className="h-10 w-10" />
            </div>
            <div className="text-lg font-bold text-slate-900">{product.name}</div>
            <div className="text-xs text-slate-500 mt-1">
              SKU: {product.sku} {product.barcode ? `• ШК: ${product.barcode}` : ''}
            </div>
            <div className="mt-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              На складі зараз: {product.total_available ?? 0} шт.
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="text-center text-sm font-semibold text-slate-700 mb-3">
              Приймання товару
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100"
              >
                <Minus className="h-5 w-5" />
              </button>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="h-12 w-24 rounded-xl border border-slate-300 text-center text-xl font-bold text-slate-900"
              />
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleReceive}
            className="w-full rounded-xl bg-emerald-600 py-3.5 text-base font-bold text-white shadow hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? 'Збереження...' : 'Прийняти товар'}
          </button>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleScanDetected}
      />

      {createOpen && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">Нова картка товару</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Назва</label>
                <input
                  type="text"
                  required
                  value={newProduct.name}
                  onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Артикул (SKU)</label>
                  <input
                    type="text"
                    required
                    value={newProduct.sku}
                    onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Штрих-код</label>
                  <input
                    type="text"
                    value={newProduct.barcode}
                    onChange={(e) => setNewProduct({ ...newProduct, barcode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Категорія</label>
                  <select
                    required
                    value={newProduct.category}
                    onChange={(e) => setNewProduct({ ...newProduct, category: Number(e.target.value) })}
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
                    value={newProduct.min_stock}
                    onChange={(e) =>
                      setNewProduct({ ...newProduct, min_stock: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#1d4b8f] px-4 py-2 text-sm font-semibold text-white"
                >
                  Створити
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
