
import React, { useState } from 'react';
import { auth } from '../firebase';
// @ts-ignore
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { useLanguage } from '../contexts/LanguageContext';

const Login: React.FC = () => {
  const { t, toggleLanguage, language, dir } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetSending, setResetSending] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetMessage('');
    
    const cleanEmail = email.trim();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanPassword) {
        setError(t('login.error'));
        return;
    }

    setLoading(true);

    const lowerEmail = cleanEmail.toLowerCase();
    const candidateEmails = [cleanEmail];
    if (lowerEmail === 'cath@gmail.com') {
      candidateEmails.push('cathlab@gmail.com');
    } else if (lowerEmail === 'cathlab@gmail.com') {
      candidateEmails.push('cath@gmail.com');
    } else if (lowerEmail === 'cath') {
      candidateEmails.push('cathlab@gmail.com', 'cath@gmail.com');
    } else if (lowerEmail === 'cathlab') {
      candidateEmails.push('cathlab@gmail.com', 'cath@gmail.com');
    }

    let lastError: any = null;
    let signedIn = false;

    for (const emailToTry of candidateEmails) {
      try {
        await signInWithEmailAndPassword(auth, emailToTry, cleanPassword);
        signedIn = true;
        break;
      } catch (err: any) {
        lastError = err;
      }
    }

    if (!signedIn && lastError) {
      if (lastError.code === 'auth/invalid-credential' || lastError.code === 'auth/user-not-found' || lastError.code === 'auth/wrong-password') {
        console.warn("Invalid login credentials attempt:", lastError.code);
        setError(
          language === 'ar'
            ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة. تأكد من كلمة المرور أو اضغط "نسيت كلمة المرور؟" لاستلام رابط تعيين جديد.'
            : 'Invalid email or password. Please verify your password or click "Forgot password?" to reset it.'
        );
      } else if (lastError.code === 'auth/too-many-requests') {
        console.warn("Login rate limited:", lastError.code);
        setError(
          language === 'ar'
            ? 'محاولات تسجيل دخول متكررة. يرجى الانتظار قليلاً أو إعادة تعيين كلمة المرور.'
            : 'Too many failed attempts. Please try again later or reset your password.'
        );
      } else {
        console.warn("Login issue:", lastError.code || lastError.message);
        setError('Error: ' + lastError.message);
      }
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setResetMessage('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(
        language === 'ar'
          ? 'يرجى كتابة بريدك الإلكتروني أولاً ثم الضغط على "نسيت كلمة المرور؟".'
          : 'Please enter your email address first, then click "Forgot password?".'
      );
      return;
    }

    setResetSending(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetMessage(
        language === 'ar'
          ? `تم إرسال رابط إعادة تعيين كلمة المرور إلى ${cleanEmail}. تفقد البريد الوارد أو الرسائل غير المرغوب فيها (Spam) ثم سجل الدخول بكلمتك الجديدة.`
          : `Password reset link sent to ${cleanEmail}. Check your inbox or Spam folder to set a new password.`
      );
    } catch (err: any) {
      setError(
        language === 'ar'
          ? 'تعذر إرسال رابط إعادة التعيين. تأكد من صحة البريد الإلكتروني أو تواصل مع الإدارة.'
          : 'Could not send reset email. Please verify your email or contact administration.'
      );
    } finally {
      setResetSending(false);
    }
  };

  const iconPosition = dir === 'rtl' ? 'right-3' : 'left-3';
  const inputPadding = dir === 'rtl' ? 'pr-10 pl-4' : 'pl-10 pr-4';

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 overflow-hidden relative" dir={dir}>
      {/* Floating Blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute bottom-[-50px] left-[10%] w-10 h-10 bg-white/10 rounded-full animate-bounce duration-[10s]"></div>
        <div className="absolute bottom-[-100px] left-[20%] w-20 h-20 bg-white/5 rounded-full animate-bounce duration-[15s]"></div>
      </div>

      <button 
        onClick={toggleLanguage} 
        className="absolute top-6 right-6 z-20 bg-white/10 text-white px-4 py-2 rounded-full backdrop-blur-sm border border-white/20 hover:bg-white/20 transition-colors font-bold text-sm"
      >
        <i className="fas fa-globe mx-2"></i>
        {language === 'ar' ? 'English' : 'العربية'}
      </button>

      <div className="bg-white/10 backdrop-blur-lg p-8 rounded-2xl shadow-2xl w-full max-w-md border border-white/20 z-10 mx-4">
        <div className="text-center mb-8">
          <div className="w-20 h-20 mx-auto mb-4 relative flex items-center justify-center">
            <img 
              src="/app-icon-3d.png" 
              alt="App Logo" 
              className="w-20 h-20 rounded-2xl shadow-2xl shadow-cyan-500/40 object-cover border border-white/30" 
              referrerPolicy="no-referrer" 
            />
          </div>
          <h2 className="text-3xl font-bold text-white mb-2">{t('login.title')}</h2>
          <p className="text-blue-200">{t('login.subtitle')}</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div className="relative">
            <i className={`fas fa-envelope absolute ${iconPosition} top-3.5 text-blue-300`}></i>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('login.email')}
              className={`w-full bg-white/90 rounded-xl py-3 ${inputPadding} focus:ring-4 focus:ring-blue-500/30 text-slate-800 font-bold`}
              required
            />
          </div>

          <div className="space-y-2">
            <div className="relative">
              <i className={`fas fa-lock absolute ${iconPosition} top-3.5 text-blue-300`}></i>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('login.password')}
                className={`w-full bg-white/90 rounded-xl py-3 ${inputPadding} focus:ring-4 focus:ring-blue-500/30 text-slate-800 font-bold`}
                required
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={resetSending}
                className="text-xs text-blue-200 hover:text-white font-bold underline underline-offset-4 transition-colors disabled:opacity-60"
              >
                {resetSending
                  ? (language === 'ar' ? 'جاري إرسال الرابط...' : 'Sending link...')
                  : (language === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot password?')}
              </button>
            </div>
          </div>

          {error && (
            <div className="bg-red-500/20 border border-red-500/50 text-red-100 p-3 rounded-lg text-sm text-center font-bold">
              {error}
            </div>
          )}

          {resetMessage && (
            <div className="bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 p-3 rounded-lg text-xs text-center font-bold leading-relaxed">
              {resetMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold py-3.5 rounded-xl shadow-lg hover:scale-[1.02] transition-all duration-200 disabled:opacity-70"
          >
            {loading ? <i className="fas fa-spinner fa-spin"></i> : t('login.button')}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
