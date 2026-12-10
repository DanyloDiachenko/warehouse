import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Warehouse } from 'lucide-react';
import { extractErrorMessage } from '../api/client';
import { authApi } from '../api/endpoints';

export function ResetPasswordPage() {
  const { uid, token } = useParams<{ uid: string; token: string }>();
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('Паролі не збігаються.');
      return;
    }

    if (!uid || !token) {
      setError('Невалідне посилання для скидання пароля.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.confirmPasswordReset({
        uid,
        token,
        new_password: newPassword,
      });
      setSuccess(true);
    } catch (err) {
      setError(extractErrorMessage(err, 'Токен прострочений або невалідний.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="rounded-2xl bg-[#152238] px-6 py-5 text-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/30 border border-blue-400/30">
              <Warehouse className="h-6 w-6 text-blue-200" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">WMS Склад</h1>
              <p className="text-xs text-slate-300">Встановлення нового пароля</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200">
          {error && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {success ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">
                Пароль успішно змінено!
              </div>
              <button
                onClick={() => navigate('/login', { replace: true })}
                className="w-full rounded-lg bg-[#1d4b8f] py-2.5 text-sm font-semibold text-white hover:bg-[#173d75]"
              >
                Увійти
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Новий пароль
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoFocus
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Мін. 8 символів, літери та цифри"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-10 text-sm focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Підтвердження пароля
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Повторіть пароль"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#1d4b8f] py-2.5 text-sm font-semibold text-white hover:bg-[#173d75] disabled:opacity-50"
              >
                {submitting ? 'Збереження...' : 'Змінити пароль'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
