import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import SlideCommit from '../components/SlideCommit';
import CodeSlots from '../components/CodeSlots';
import DecryptedText from '../components/DecryptedText';
import ShinyText from '../components/ShinyText';
import StickerPeel from '../components/StickerPeel';
import Grainient from '../components/Grainient';
import { loginAdmin, verifyAdminCode } from '../lib/api';

export default function AuthPage({ onAuthSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailScroll, setEmailScroll] = useState(0);
  const [passScroll, setPassScroll] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [sliderWidth, setSliderWidth] = useState(360);
  const [sliderKey, setSliderKey] = useState(0);

  // State Popup Verifikasi Kode Auth
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [codeStatus, setCodeStatus] = useState('idle'); // 'idle' | 'error' | 'success'
  const [codeErrorMsg, setCodeErrorMsg] = useState('');

  const formWrapRef = useRef(null);
  const pendingAuthRef = useRef(null);

  useEffect(() => {
    const el = formWrapRef.current;
    if (!el) return undefined;
    const updateWidth = () => {
      if (el.offsetWidth > 0) setSliderWidth(el.offsetWidth);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!showOtpModal) return undefined;
    const onKeyDown = e => {
      if (e.key === 'Escape' && codeStatus !== 'success') {
        handleCloseOtpModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showOtpModal, codeStatus]);

  const handleConfirmSlide = async () => {
    setErrorMsg('');
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      const msg = 'Email dan kata sandi admin wajib diisi.';
      setErrorMsg(msg);
      throw new Error(msg);
    }

    try {
      const res = await loginAdmin(cleanEmail, password);
      const preAuthToken =
        res?.preAuthToken ||
        res?.pre_auth_token ||
        res?.token ||
        res?.tempToken ||
        'local-pre-auth';

      pendingAuthRef.current = {
        email: res?.email || cleanEmail,
        preAuthToken
      };
    } catch (err) {
      const msg =
        err?.message || 'Akses ditolak. Email atau kata sandi admin tidak sesuai.';
      setErrorMsg(msg);
      throw new Error(msg);
    }
  };

  const handleSlideDone = () => {
    if (!pendingAuthRef.current) return;
    setTimeout(() => {
      setCodeStatus('idle');
      setCodeErrorMsg('');
      setShowOtpModal(true);
    }, 350);
  };

  const handleCloseOtpModal = () => {
    if (codeStatus === 'success') return;
    pendingAuthRef.current = null;
    setShowOtpModal(false);
    setCodeStatus('idle');
    setCodeErrorMsg('');
    setSliderKey(prev => prev + 1);
  };

  const handleVerifyCode = async enteredCode => {
    const pending = pendingAuthRef.current;
    if (!pending) {
      setCodeStatus('error');
      setCodeErrorMsg('Sesi verifikasi tidak ditemukan. Silakan tutup dan geser ulang.');
      return;
    }

    try {
      const authData = await verifyAdminCode(pending.preAuthToken, enteredCode);
      const rawUser = authData?.user || authData?.admin || authData || {};

      const normalizedAuth = {
        ...(typeof authData === 'object' && authData !== null ? authData : {}),
        ...(typeof rawUser === 'object' && rawUser !== null ? rawUser : {}),
        role: rawUser?.role || authData?.role || 'admin',
        name: rawUser?.name || authData?.name || 'Admin RazorHook',
        email:
          rawUser?.email ||
          authData?.email ||
          pending.email ||
          email.trim().toLowerCase(),
        avatar: rawUser?.avatar || authData?.avatar || '/ppig.svg',
        token:
          authData?.token ||
          authData?.accessToken ||
          authData?.access_token ||
          rawUser?.token ||
          ''
      };

      setCodeErrorMsg('');
      setCodeStatus('success');

      setTimeout(() => {
        if (typeof onAuthSuccess === 'function') {
          onAuthSuccess(normalizedAuth);
        } else {
          localStorage.setItem('razorhook_session', JSON.stringify(normalizedAuth));
          window.location.reload();
        }
      }, 650);
    } catch (err) {
      setCodeStatus('error');
      setCodeErrorMsg(
        err?.message || 'Kode autentikasi salah. Silakan masukkan ulang 6 digit.'
      );
    }
  };

  const maskedPasswordText = showPassword ? password : '•'.repeat(password.length);

  return (
    <div className="min-h-screen w-full bg-[#FFFFFF] text-[#1A1A1A] grid grid-cols-1 lg:grid-cols-2">
      {/* =========================================================
          KOLOM KIRI: FORM LOGIN ADMIN
         ========================================================= */}
      <div className="flex flex-col justify-between px-6 sm:px-12 py-7 bg-[#FFFFFF]">
        <header className="w-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative w-8 h-1 -ml-5 shrink-0" title="RazorHook">
              <StickerPeel
                imageSrc="/logo.svg"
                width={80}
                rotate={0}
                finish="gloss"
                peelBackHoverPct={28}
                peelBackActivePct={45}
                curlRadius={7}
                backColor="#e4e4e7"
                lightingIntensity={0.6}
                shadowIntensity={0.45}
                followPointer={true}
                draggable={false}
                intro={true}
                initialPosition="center"
              />
            </div>

            <ShinyText
              text="RazorHook"
              color="#1A1A1A"
              shineColor="#FF8C00"
              speed={2.2}
              delay={1}
              shineWidth={45}
              softness={0.85}
              direction="right"
              trigger="loop"
              className="text-3xl font-extrabold tracking-tight leading-none"
            />

            <span className="px-3.5 py-2 text-xs font-bold rounded-full border border-[#D3D3D3] bg-[#FFFFF0] text-[#1A1A1A] leading-none">
              Goat
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#82858B] shrink-0">
            <ShieldCheck size={15} className="text-[#FF8C00]" />
            <span>Private Access</span>
          </span>
        </header>

        <main ref={formWrapRef} className="w-full max-w-[360px] mx-auto my-auto py-10">
          <div className="text-center mb-7">
            <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-[#F5F5F5] border border-[#D3D3D3] flex items-center justify-center">
              <Lock size={20} className="text-[#FF8C00]" />
            </div>
            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#1A1A1A]">
              Login Administrator
            </h1>
            <p className="mt-1.5 text-xs sm:text-[13px] font-medium text-[#A9A9A9]">
              Isi kredensial lalu geser tombol untuk membuka verifikasi kode.
            </p>
          </div>

          <form onSubmit={e => e.preventDefault()} className="space-y-3">
            <div className="relative h-11 rounded-xl bg-[#FFFFFF] border border-[#D3D3D3] focus-within:border-[#FF8C00] focus-within:bg-[#FFFFF0]/40 transition-colors overflow-hidden">
              {email.length > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center px-3.5 overflow-hidden text-sm font-medium text-[#1A1A1A]"
                >
                  <span
                    className="inline-block whitespace-nowrap"
                    style={{ transform: `translateX(-${emailScroll}px)` }}
                  >
                    <DecryptedText
                      text={email}
                      animateOn="view"
                      effect="scramble"
                      sequential={false}
                      speed={24}
                      maxIterations={6}
                      scrambleColor="#FF8C00"
                      characters="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@._-"
                      style={{ whiteSpace: 'nowrap' }}
                    />
                  </span>
                </div>
              )}

              <input
                type="email"
                autoComplete="username"
                value={email}
                onScroll={e => setEmailScroll(e.currentTarget.scrollLeft)}
                onChange={e => {
                  setEmail(e.target.value);
                  setEmailScroll(e.target.scrollLeft);
                  setErrorMsg('');
                }}
                placeholder="Email admin"
                className={`relative z-10 w-full h-full px-3.5 bg-transparent text-sm font-medium outline-none placeholder:text-[#A9A9A9] ${
                  email.length > 0
                    ? 'text-transparent caret-[#FF8C00] selection:bg-[#FF8C00]/20 selection:text-transparent'
                    : 'text-[#1A1A1A]'
                }`}
              />
            </div>

            <div className="relative h-11 rounded-xl bg-[#FFFFFF] border border-[#D3D3D3] focus-within:border-[#FF8C00] focus-within:bg-[#FFFFF0]/40 transition-colors overflow-hidden">
              {password.length > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center pl-3.5 pr-10 overflow-hidden text-sm font-medium text-[#1A1A1A]"
                >
                  <span
                    className="inline-block whitespace-nowrap"
                    style={{ transform: `translateX(-${passScroll}px)` }}
                  >
                    <DecryptedText
                      text={maskedPasswordText}
                      animateOn="view"
                      effect="scramble"
                      sequential={false}
                      speed={24}
                      maxIterations={6}
                      scrambleColor="#FF8C00"
                      characters="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*•"
                      style={{ whiteSpace: 'nowrap' }}
                    />
                  </span>
                </div>
              )}

              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onScroll={e => setPassScroll(e.currentTarget.scrollLeft)}
                onChange={e => {
                  setPassword(e.target.value);
                  setPassScroll(e.target.scrollLeft);
                  setErrorMsg('');
                }}
                placeholder="Kata sandi admin"
                className={`relative z-10 w-full h-full pl-3.5 pr-10 bg-transparent text-sm font-medium outline-none placeholder:text-[#A9A9A9] ${
                  password.length > 0
                    ? 'text-transparent caret-[#FF8C00] selection:bg-[#FF8C00]/20 selection:text-transparent'
                    : 'text-[#1A1A1A]'
                }`}
              />

              <button
                type="button"
                onClick={() => setShowPassword(prev => !prev)}
                aria-label="Tampilkan atau sembunyikan kata sandi"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 text-[#A9A9A9] hover:text-[#1A1A1A] transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {errorMsg && (
              <p className="text-xs font-semibold text-[#1A1A1A] bg-[#FFFFF0] border border-[#FF8C00] rounded-xl px-3 py-2 text-left">
                {errorMsg}
              </p>
            )}

            <div className="pt-1 flex justify-center">
              <SlideCommit
                key={sliderKey}
                label="Geser untuk Buka Berangkas"
                doneLabel="Kredensial Cocok"
                errorLabel="Akses Ditolak"
                onConfirm={handleConfirmSlide}
                onDone={handleSlideDone}
                trackColor="#1A1A1A"
                handleColor="#FF8C00"
                successColor="#FF8C00"
                dangerColor="#e5484d"
                width={sliderWidth}
                height={50}
                radius={14}
                speed={52}
                returnBounce={0.38}
                landingDip={0.026}
                holdMs={750}
              />
            </div>
          </form>

          <div className="mt-6 p-3 rounded-xl bg-[#F5F5F5] border border-[#D3D3D3] text-left">
            <p className="text-[11px] font-bold text-[#1A1A1A] mb-1">
              Autentikasi Server Rust + JWT Aktif:
            </p>
            <p className="text-[11px] font-medium text-[#82858B]">
              Kredensial & kode 6 digit diverifikasi langsung melalui backend Rust (`server/.env`).
            </p>
          </div>
        </main>

        <footer className="text-center text-[11px] font-medium text-[#A9A9A9]">
          RazorHook Private Vault • Autentikasi Dua Langkah Aktif
        </footer>
      </div>

      {/* =========================================================
          KOLOM KANAN: KARTU SHOWCASE BRAND DENGAN GRAINIENT WEBGL2
         ========================================================= */}
      <div className="hidden lg:block p-4 bg-[#FFFFFF]">
        <div className="relative h-full w-full rounded-[28px] overflow-hidden border border-[#D3D3D3] bg-[#F5F5F5] p-11 xl:p-14 flex flex-col justify-between">
          <div className="absolute inset-0 z-0">
            <Grainient
              colors={['#F5F5F5', '#FFFFF0', '#FFE8CC', '#FFB866', '#FF8C00']}
              type="linear"
              angle={135}
              bands={1}
              softness={1}
              flow={0.85}
              scale={1.15}
              speed={1.1}
              silk={0.35}
              grainAmount={0.055}
              grainSize={1.2}
              grainAnimated={true}
              contrast={1}
              saturation={1}
              interactive={true}
              stir={1.1}
              clickSwirl={true}
              intro={true}
            />
          </div>

          <div className="relative z-10 max-w-md pointer-events-none select-none">
            <span className="inline-block w-8 h-1 rounded-full bg-[#FF8C00] mb-5" />
            <h2 className="text-3xl xl:text-[34px] font-bold leading-[1.18] tracking-tight text-[#1A1A1A]">
              Berangkas animasi pribadi khusus administrator
            </h2>
            <p className="mt-3 text-sm font-medium text-[#5C5F66]">
              Kelola, pratinjau langsung, dan salin seluruh aset kode animasimu dari satu ruang terkunci.
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-4 gap-4 pt-8 border-t border-[#1A1A1A]/12 pointer-events-none select-none">
            <div>
              <p className="text-lg font-extrabold text-[#1A1A1A]">2FA</p>
              <p className="text-[11px] font-semibold text-[#1A1A1A]/65">
                Code Verify
              </p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#1A1A1A]">Rust</p>
              <p className="text-[11px] font-semibold text-[#1A1A1A]/65">
                Axum API
              </p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#1A1A1A]">Cloud</p>
              <p className="text-[11px] font-semibold text-[#1A1A1A]/65">
                Supabase DB
              </p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#1A1A1A]">JSON</p>
              <p className="text-[11px] font-semibold text-[#1A1A1A]/65">
                Export Backup
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================
          POPUP MODAL: VERIFIKASI 6-DIGIT AUTH CODE (<CodeSlots />)
         ========================================================= */}
      {showOtpModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1A1A]/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={handleCloseOtpModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="otp-modal-title"
            className="relative w-full max-w-[400px] rounded-3xl bg-[#FFFFFF] border border-[#D3D3D3] shadow-2xl p-6 sm:p-7 text-center"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={handleCloseOtpModal}
              disabled={codeStatus === 'success'}
              aria-label="Tutup popup verifikasi"
              className="absolute top-4 right-4 w-8 h-8 rounded-xl bg-[#F5F5F5] hover:bg-[#FF8C00] disabled:opacity-40 text-[#1A1A1A] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>

            <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-[#FFFFF0] border border-[#FF8C00] flex items-center justify-center">
              <KeyRound size={20} className="text-[#FF8C00]" />
            </div>

            <h2
              id="otp-modal-title"
              className="text-xl sm:text-[22px] font-extrabold tracking-tight text-[#1A1A1A]"
            >
              Kode Autentikasi
            </h2>
            <p className="mt-1.5 text-xs sm:text-[13px] font-medium text-[#82858B]">
              Masukkan 6 digit kode untuk{' '}
              <span className="font-bold text-[#1A1A1A]">
                {pendingAuthRef.current?.email || email}
              </span>
            </p>

            <div className="my-6 flex justify-center">
              <CodeSlots
                length={6}
                status={codeStatus}
                autoFocus={true}
                onChange={() => {
                  if (codeStatus === 'error') {
                    setCodeStatus('idle');
                  }
                }}
                onComplete={handleVerifyCode}
                accentColor="#FF8C00"
                inkColor="#FF8C00"
                slotColor="#F5F5F5"
                digitColor="#1A1A1A"
                dangerColor="#e5484d"
                slotSize={44}
                gap={8}
                radius={12}
                bounce={0.22}
                settle={0.3}
                rise={8}
                cascade={20}
                ariaLabel="Kode autentikasi administrator"
              />
            </div>

            {codeErrorMsg && (
              <p className="mb-4 text-xs font-semibold text-[#1A1A1A] bg-[#FFFFF0] border border-[#FF8C00] rounded-xl px-3 py-2">
                {codeErrorMsg}
              </p>
            )}

            <div className="pt-3 border-t border-[#D3D3D3]/70 flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#A9A9A9]">
                Verifikasi via <strong className="text-[#FF8C00]">Rust API</strong>
              </span>

              <button
                type="button"
                onClick={handleCloseOtpModal}
                disabled={codeStatus === 'success'}
                className="font-bold text-[#82858B] hover:text-[#1A1A1A] disabled:opacity-40 transition-colors cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}