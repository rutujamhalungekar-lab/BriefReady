import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  evaluatePasswordStrength,
  validateEmailFormat,
  validateFullName,
} from '../utils/authValidation';

interface AccountSettingsViewProps {
  projectCount: number;
}

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({ projectCount }) => {
  const {
    user,
    profile,
    hasPasswordProvider,
    hasGoogleProvider,
    hasGithubProvider,
    updateFullName,
    requestEmailUpdate,
    changePassword,
    linkAccountPassword,
    sendVerificationEmail,
    refreshProfile,
    logout,
    deleteAccount,
  } = useAuth();

  // Profile Name state
  const [fullNameInput, setFullNameInput] = useState(
    profile?.fullName || user?.displayName || ''
  );
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Email Update state
  const [newEmail, setNewEmail] = useState(profile?.email || user?.email || '');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [showEmailPass, setShowEmailPass] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmNewPwd, setShowConfirmNewPwd] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Delete Account state
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePwd, setShowDeletePwd] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const pwdStrength = evaluatePasswordStrength(newPassword);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameFeedback(null);
    const err = validateFullName(fullNameInput);
    if (err) {
      setNameFeedback({ type: 'err', text: err });
      return;
    }
    setSavingName(true);
    try {
      await updateFullName(fullNameInput);
      setNameFeedback({ type: 'ok', text: 'Full name updated successfully.' });
    } catch (e) {
      setNameFeedback({
        type: 'err',
        text: e instanceof Error ? e.message : 'Unable to update full name.',
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleEmailUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailFeedback(null);
    if (!validateEmailFormat(newEmail)) {
      setEmailFeedback({ type: 'err', text: 'Please enter a valid email address.' });
      return;
    }
    if (newEmail.trim().toLowerCase() === (user?.email || '').toLowerCase()) {
      setEmailFeedback({ type: 'err', text: 'New email matches your current email address.' });
      return;
    }
    if (hasPasswordProvider && !emailCurrentPassword) {
      setEmailFeedback({
        type: 'err',
        text: 'Please enter your current password to verify email updates.',
      });
      return;
    }
    setSavingEmail(true);
    try {
      await requestEmailUpdate({
        newEmail,
        currentPassword: emailCurrentPassword,
      });
      setEmailCurrentPassword('');
      setEmailFeedback({
        type: 'ok',
        text: `Verification email sent to ${newEmail.trim()}. Click the link in that email to complete your address update.`,
      });
    } catch (e) {
      setEmailFeedback({
        type: 'err',
        text: e instanceof Error ? e.message : 'Unable to request email update.',
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSendVerification = async () => {
    setEmailFeedback(null);
    setVerifyingEmail(true);
    try {
      await sendVerificationEmail();
      setEmailFeedback({
        type: 'ok',
        text: `Verification email sent to ${user?.email}. After verifying, click Refresh Status.`,
      });
    } catch (e) {
      setEmailFeedback({
        type: 'err',
        text: e instanceof Error ? e.message : 'Failed to send verification email.',
      });
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (hasPasswordProvider && !currentPassword) {
      setPasswordFeedback({ type: 'err', text: 'Please enter your current password.' });
      return;
    }
    if (!pwdStrength.isValid) {
      setPasswordFeedback({
        type: 'err',
        text: 'New password must be at least 8 characters with uppercase, lowercase, number, and special character.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({
        type: 'err',
        text: 'New password and confirmation password do not match.',
      });
      return;
    }
    if (hasPasswordProvider && newPassword === currentPassword) {
      setPasswordFeedback({
        type: 'err',
        text: 'New password must be different from your current password.',
      });
      return;
    }

    setSavingPassword(true);
    try {
      if (hasPasswordProvider) {
        await changePassword({ currentPassword, newPassword });
        setPasswordFeedback({
          type: 'ok',
          text: 'Your password has been updated securely.',
        });
      } else {
        await linkAccountPassword(newPassword);
        setPasswordFeedback({
          type: 'ok',
          text: 'Password added to your account. You can now sign in with either Google or Email & Password.',
        });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (e) {
      setPasswordFeedback({
        type: 'err',
        text: e instanceof Error ? e.message : 'Failed to update password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (hasPasswordProvider && !deletePassword) {
      setDeleteError('Please enter your current password to confirm permanent account deletion.');
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount(hasPasswordProvider ? deletePassword : undefined);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete account.');
      setDeleting(false);
    }
  };

  const displayName = profile?.fullName || user?.displayName || 'BriefReady User';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-4 border-b border-[#D9E2F5] dark:border-[#3B4296] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Account Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage your profile identity, email verification, password security, and session.
          </p>
        </div>

        <button
          type="button"
          onClick={() => logout()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#242868] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 text-[#D91B73]" />
          Sign Out
        </button>
      </div>

      {/* Profile Overview Card */}
      <div className="p-6 rounded-xl bg-gradient-to-r from-[#0638D8] via-[#6D28D9] to-[#D91B73] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center font-display text-xl font-bold text-white shrink-0">
            {initials || 'U'}
          </div>
          <div className="min-w-0">
            <div className="text-lg font-bold text-white truncate">{displayName}</div>
            <div className="text-xs text-blue-100 truncate">{user?.email}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-blue-100/90">
              <span>{projectCount} private saved {projectCount === 1 ? 'project' : 'projects'}</span>
              <span aria-hidden="true">·</span>
              <span>
                {user?.emailVerified ? 'Email verified' : 'Email verification pending'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Sign-in:{' '}
                {[
                  hasGoogleProvider ? 'Google' : null,
                  hasGithubProvider ? 'GitHub' : null,
                  hasPasswordProvider ? 'Password' : null,
                ]
                  .filter(Boolean)
                  .join(' & ') || 'Email'}
              </span>
            </div>
          </div>
        </div>

        {!user?.emailVerified && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSendVerification}
              disabled={verifyingEmail}
              className="px-3.5 py-2 rounded-lg bg-white text-[#0638D8] text-xs font-semibold hover:bg-blue-50 transition-colors disabled:opacity-60"
            >
              {verifyingEmail ? 'Sending...' : 'Verify Email'}
            </button>
            <button
              type="button"
              onClick={() => refreshProfile()}
              aria-label="Refresh verification status"
              className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Update Full Name */}
      <form
        onSubmit={handleSaveName}
        className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-4"
      >
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-[#155EEF] dark:text-blue-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Profile Information
          </h2>
        </div>

        {nameFeedback && (
          <div
            className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
              nameFeedback.type === 'ok'
                ? 'bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 text-cyan-900 dark:text-cyan-200'
                : 'bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 text-pink-800 dark:text-pink-200'
            }`}
          >
            {nameFeedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0891B2]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D91B73]" />
            )}
            <span>{nameFeedback.text}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="account-full-name"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Full Name
          </label>
          <input
            id="account-full-name"
            type="text"
            maxLength={100}
            value={fullNameInput}
            onChange={(e) => setFullNameInput(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
          />
        </div>

        <button
          type="submit"
          disabled={savingName}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-semibold hover:from-[#1D4ED8] hover:to-[#6D28D9] transition-all disabled:opacity-60"
        >
          {savingName ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save Full Name
        </button>
      </form>

      {/* Update Email Address */}
      <form
        onSubmit={handleEmailUpdate}
        className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-4"
      >
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-[#7C3AED] dark:text-violet-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Email Address
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          For security, changing your email requires your current password and sends a confirmation link to the new email address before switching.
        </p>

        {emailFeedback && (
          <div
            className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
              emailFeedback.type === 'ok'
                ? 'bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 text-cyan-900 dark:text-cyan-200'
                : 'bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 text-pink-800 dark:text-pink-200'
            }`}
          >
            {emailFeedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0891B2]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D91B73]" />
            )}
            <span>{emailFeedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="account-new-email"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="account-new-email"
              type="email"
              maxLength={254}
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
            />
          </div>

          {hasPasswordProvider && (
            <div>
              <label
                htmlFor="account-email-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Current Password
              </label>
              <div className="relative">
                <input
                  id="account-email-password"
                  type={showEmailPass ? 'text' : 'password'}
                  value={emailCurrentPassword}
                  onChange={(e) => setEmailCurrentPassword(e.target.value)}
                  placeholder="Confirm current password"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
                />
                <button
                  type="button"
                  onClick={() => setShowEmailPass((s) => !s)}
                  aria-label={showEmailPass ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showEmailPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={savingEmail}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors disabled:opacity-60"
        >
          {savingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
          Send Email Update Verification
        </button>
      </form>

      {/* Dedicated Change / Add Password Section */}
      <form
        onSubmit={handleChangePassword}
        className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] space-y-4"
        noValidate
      >
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#D91B73] dark:text-pink-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {hasPasswordProvider ? 'Change Password' : 'Add a Password to Your Account'}
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {hasPasswordProvider
            ? 'Verify your current password and choose a strong new password (8+ characters, uppercase, lowercase, number, and special character).'
            : `You signed in with ${hasGithubProvider && !hasGoogleProvider ? 'GitHub' : hasGoogleProvider && !hasGithubProvider ? 'Google' : 'an external provider'}. Optionally set a strong password below if you also want to sign in with your email and password.`}
        </p>

        {passwordFeedback && (
          <div
            className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
              passwordFeedback.type === 'ok'
                ? 'bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 text-cyan-900 dark:text-cyan-200'
                : 'bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 text-pink-800 dark:text-pink-200'
            }`}
          >
            {passwordFeedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0891B2]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D91B73]" />
            )}
            <span>{passwordFeedback.text}</span>
          </div>
        )}

        {hasPasswordProvider && (
          <div>
            <label
              htmlFor="change-current-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Current Password
            </label>
            <div className="relative">
              <input
                id="change-current-password"
                type={showCurrentPwd ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPwd((s) => !s)}
                aria-label={showCurrentPwd ? 'Hide current password' : 'Show current password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="change-new-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              New Password
            </label>
            <div className="relative">
              <input
                id="change-new-password"
                type={showNewPwd ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new strong password"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
              />
              <button
                type="button"
                onClick={() => setShowNewPwd((s) => !s)}
                aria-label={showNewPwd ? 'Hide new password' : 'Show new password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="change-confirm-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Confirm New Password
            </label>
            <div className="relative">
              <input
                id="change-confirm-password"
                type={showConfirmNewPwd ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
              />
              <button
                type="button"
                onClick={() => setShowConfirmNewPwd((s) => !s)}
                aria-label={
                  showConfirmNewPwd ? 'Hide confirm new password' : 'Show confirm new password'
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showConfirmNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {newPassword.length > 0 && (
          <div className="p-3 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Password strength</span>
              <span className="font-semibold text-[#155EEF] dark:text-blue-400">
                {pwdStrength.label}
              </span>
            </div>
            <div className="flex flex-wrap gap-3 text-[11px]">
              {[
                { ok: pwdStrength.checks.minLength, text: '8+ chars' },
                { ok: pwdStrength.checks.uppercase, text: 'Uppercase' },
                { ok: pwdStrength.checks.lowercase, text: 'Lowercase' },
                { ok: pwdStrength.checks.number, text: 'Number' },
                { ok: pwdStrength.checks.special, text: 'Special char' },
              ].map((rule) => (
                <span
                  key={rule.text}
                  className={`inline-flex items-center gap-1 ${
                    rule.ok ? 'text-[#0891B2] dark:text-cyan-400 font-medium' : 'text-slate-500'
                  }`}
                >
                  {rule.ok ? <Check className="w-3 h-3" /> : <X className="w-3 h-3 opacity-60" />}
                  {rule.text}
                </span>
              ))}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={savingPassword}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-xs font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all disabled:opacity-60"
        >
          {savingPassword ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5" />
          )}
          Update Password
        </button>
      </form>

      {/* Delete Account Section */}
      <div className="p-6 rounded-xl bg-white dark:bg-[#242868] border border-pink-200 dark:border-pink-900/60 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#D91B73] dark:text-pink-400">
            Delete Account
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Permanently remove your account profile and all {projectCount} saved project briefs from BriefReady. This action cannot be undone.
          </p>
        </div>

        {!confirmDeleteOpen ? (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-pink-300 dark:border-pink-800 text-xs font-semibold text-[#D91B73] dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete My Account
          </button>
        ) : (
          <form onSubmit={handleDeleteAccount} className="space-y-3 pt-2 border-t border-pink-100 dark:border-pink-900/40">
            {deleteError && (
              <div className="p-3 rounded-lg bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 text-xs text-pink-800 dark:text-pink-200">
                {deleteError}
              </div>
            )}
            {hasPasswordProvider ? (
              <div>
                <label
                  htmlFor="delete-confirm-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Enter Current Password to Confirm Deletion
                </label>
                <div className="relative max-w-sm">
                  <input
                    id="delete-confirm-password"
                    type={showDeletePwd ? 'text' : 'password'}
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full pl-3.5 pr-10 py-2 rounded-lg border border-pink-300 dark:border-pink-800 bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDeletePwd((s) => !s)}
                    aria-label={showDeletePwd ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    {showDeletePwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                You will be prompted to confirm with your sign-in provider before permanently deleting your account and projects.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D91B73] text-white text-xs font-semibold hover:bg-[#BE1563] disabled:opacity-60"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                {deleting ? 'Deleting Account...' : 'Permanently Delete Account'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setDeletePassword('');
                  setDeleteError(null);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
