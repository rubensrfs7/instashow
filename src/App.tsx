/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, FormEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Settings, Play, Pause, ChevronLeft, ChevronRight, Maximize2, Minimize2, Loader2, AlertCircle } from "lucide-react";
import axios from "axios";
import { InstagramMedia, AppSettings } from "./types";

const DEFAULT_SETTINGS: AppSettings = {
  interval: 5,
  theme: "dark",
  username: "YourAccount",
  backgroundImageUrl: "",
  customLogoUrl: "",
  syncInterval: 5,
};

const DEMO_MEDIA: InstagramMedia[] = [
  { id: "1", media_url: "https://picsum.photos/800/600?random=1", media_type: "IMAGE", timestamp: new Date().toISOString(), username: "demo_user" },
  { id: "2", media_url: "https://picsum.photos/800/600?random=2", media_type: "IMAGE", timestamp: new Date().toISOString(), username: "demo_user" },
  { id: "3", media_url: "https://picsum.photos/800/600?random=3", media_type: "IMAGE", timestamp: new Date().toISOString(), username: "demo_user" },
];

export default function App() {
  const [media, setMedia] = useState<InstagramMedia[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isConfigured, setIsConfigured] = useState(false);
  const [profileData, setProfileData] = useState<{ username?: string; profilePictureUrl?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showSetup, setShowSetup] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem("instagram_slideshow_settings");
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_SETTINGS, ...parsed };
      }
    } catch (e) {
      console.error("Failed to load settings", e);
    }
    return DEFAULT_SETTINGS;
  });

  useEffect(() => {
    localStorage.setItem("instagram_slideshow_settings", JSON.stringify(settings));
  }, [settings]);
  const [progress, setProgress] = useState(0);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isControlsVisible, setIsControlsVisible] = useState(true);

  useEffect(() => {
    let timeout: NodeJS.Timeout;

    const handleMouseMove = () => {
      setIsControlsVisible(true);
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        setIsControlsVisible(false);
      }, 3000);
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      clearTimeout(timeout);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  // Setup form state
  const [setupData, setSetupData] = useState({ accessToken: "", userId: "" });

  const checkStatus = useCallback(async () => {
    try {
      const res = await axios.get("/api/instagram/status");
      setIsConfigured(res.data.configured);
      if (res.data.configured) {
        setProfileData({
          username: res.data.username,
          profilePictureUrl: res.data.profilePictureUrl
        });
      } else {
        setShowSetup(true);
      }
    } catch (err) {
      console.error("Status check failed", err);
    }
  }, []);

  const fetchMedia = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await axios.get("/api/instagram/media");
      if (Array.isArray(response.data) && response.data.length > 0) {
        setMedia(response.data);
        setError(null);
      } else {
        // Fallback to demo media if API returns no data
        setMedia(DEMO_MEDIA);
        setError("Nenhuma mídia encontrada no Instagram. Exibindo exemplos.");
      }
    } catch (err: any) {
      const errorData = err.response?.data;
      console.error("Fetch media error:", errorData);
      
      const errorType = typeof errorData === 'string' ? errorData : errorData?.type;
      
      if (errorType === 'OAuthException' || (typeof errorData === 'string' && errorData.includes('OAuthException'))) {
          alert("Sua sessão do Instagram expirou. Por favor, reconfigure a conta.");
          setShowSetup(true);
      }
      setMedia(DEMO_MEDIA);
      setError((typeof errorData === 'string' ? errorData : errorData?.error) || "Falha ao conectar. Exibindo exemplos.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await axios.post("/api/instagram/config", setupData);
      setIsConfigured(true);
      setShowSetup(false);
      checkStatus(); // Refresh profile info
      fetchMedia();
    } catch (err: any) {
      const errorMsg = "Não foi possível conectar com o Instagram. Por favor, verifique se o seu User ID e Access Token estão corretos e tente novamente.";
      alert(errorMsg);
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post("/api/instagram/logout");
      setIsConfigured(false);
      setMedia([]);
      setProfileData({});
      setShowSetup(true);
      setShowSettings(false);
    } catch (err) {
      console.error("Logout failed", err);
    }
  };

  // useEffect(() => {
  //   checkStatus();
  // }, [checkStatus]);

  useEffect(() => {
    if (isConfigured) {
      fetchMedia();
      const intervalMinutes = settings.syncInterval || 5;
      const refreshInterval = setInterval(fetchMedia, intervalMinutes * 60 * 1000);
      return () => clearInterval(refreshInterval);
    }
  }, [isConfigured, fetchMedia, settings.syncInterval]);

  // Slideshow progress and rotation
  useEffect(() => {
    let intervalId: NodeJS.Timeout;
    let progressInterval: NodeJS.Timeout;

    if (isPlaying && media.length > 0) {
      const stepTime = 100; // 100ms updates for progress
      const totalSteps = (settings.interval * 1000) / stepTime;
      let currentStep = 0;

      progressInterval = setInterval(() => {
        currentStep++;
        setProgress((currentStep / totalSteps) * 100);
      }, stepTime);

      intervalId = setInterval(() => {
        currentStep = 0;
        setCurrentIndex((prev) => (prev + 1) % media.length);
      }, settings.interval * 1000);
    }
    return () => {
      clearInterval(intervalId);
      clearInterval(progressInterval);
    };
  }, [isPlaying, media.length, settings.interval]);

  useEffect(() => {
    setMediaLoaded(false);
  }, [currentIndex, media]);

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % media.length);
    setProgress(0);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + media.length) % media.length);
    setProgress(0);
  };

  const activeMedia = media[currentIndex];

  if (isLoading && media.length === 0 && isConfigured) {
    return (
      <div className="flex h-screen items-center justify-center bg-neutral-950 text-white font-sans">
        <div className="flex flex-col items-center gap-6">
          <div className="relative">
            <Loader2 className="h-10 w-10 animate-spin text-white/20" />
            <div className="absolute inset-0 h-10 w-10 animate-pulse bg-white/5 rounded-full blur-xl" />
          </div>
          <p className="text-[10px] tracking-[0.4em] text-white/40 uppercase font-light">Sincronizando Feed</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative h-screen w-screen overflow-hidden font-sans transition-colors duration-1000 ${settings.theme === "dark" ? "bg-neutral-950 text-white" : "bg-neutral-50 text-neutral-900"}`}>
      
      {/* Custom Background Image */}
      {settings.backgroundImageUrl && (
        <>
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-1000 z-0"
            style={{ backgroundImage: `url(${settings.backgroundImageUrl})` }}
          />
          <div className={`absolute inset-0 z-0 ${settings.theme === "dark" ? "bg-black/45" : "bg-white/45"} backdrop-blur-[2px] transition-all duration-1000`} />
        </>
      )}

      {/* Decorative Light Leaks */}
      {!settings.backgroundImageUrl && (
        <>
          <div className={`absolute -top-32 -left-32 w-[500px] h-[500px] rounded-full blur-[120px] pointer-events-none ${settings.theme === "dark" ? "bg-purple-600/5" : "bg-purple-600/10"}`} />
          <div className={`absolute -bottom-32 -right-32 w-[500px] h-[500px] rounded-full blur-[120px] pointer-events-none ${settings.theme === "dark" ? "bg-blue-600/5" : "bg-blue-600/10"}`} />
        </>
      )}

      {/* Main Slideshow Stage */}
      <div className="absolute inset-0 flex items-center justify-center p-8 md:p-16">
        <AnimatePresence mode="wait">
          {activeMedia ? (
            <motion.div
              key={activeMedia.id}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full h-full flex items-center justify-center"
            >
              <div className="relative group">
                {activeMedia.media_type === "VIDEO" ? (
                  <video
                    src={activeMedia.media_url}
                    autoPlay
                    loop
                    muted
                    playsInline
                    onLoadedData={() => setMediaLoaded(true)}
                    onCanPlay={() => setMediaLoaded(true)}
                    className="max-h-[80vh] max-w-full rounded-2xl shadow-[0_32px_64px_-16px_rgba(0,0,0,0.5)] border border-white/5 object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <img
                    src={activeMedia.media_url}
                    alt={`Instagram media by ${activeMedia.username}`}
                    onLoad={() => setMediaLoaded(true)}
                    className="max-h-[80vh] max-w-full rounded-2xl shadow-[0_32px_64px_-16px_rgba(0,0,0,0.5)] border border-white/5 object-contain"
                    referrerPolicy="no-referrer"
                  />
                )}
                
                {/* Source Badge */}
                {mediaLoaded && (
                  <div className={`absolute top-6 left-6 px-4 py-2 rounded-full backdrop-blur-md border ${settings.theme === "dark" ? "bg-black/20 border-white/10" : "bg-black/5 border-neutral-900/10"} flex items-center gap-2`}>
                    <div className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      activeMedia.source === "story" 
                        ? "bg-gradient-to-tr from-pink-500 to-purple-600" 
                        : (activeMedia.source === "mention" || activeMedia.source === "tag")
                        ? "bg-cyan-400" 
                        : "bg-red-500"
                    }`}></div>
                    <span className={`text-[9px] font-bold uppercase tracking-widest ${settings.theme === "dark" ? "text-white/90" : "text-neutral-900/90"}`}>
                      {activeMedia.source === "story" 
                        ? "Story Ativo" 
                        : (activeMedia.source === "mention" || activeMedia.source === "tag")
                        ? "Marcação Ativa" 
                        : "Feed Ativo"}
                    </span>
                  </div>
                )}
              </div>
            </motion.div>
          ) : !showSetup && (
            <div className={`text-center space-y-4 ${settings.theme === "dark" ? "text-white opacity-80" : "text-neutral-900 opacity-80"}`}>
              <AlertCircle className="w-12 h-12 mx-auto stroke-[1]" />
              <p className="text-xs uppercase tracking-[0.3em]">{error?.includes("OAuthException") ? "Credenciais inválidas ou expiradas. Por favor, reconfigure sua conta." : (error || "Nenhuma mídia encontrada")}</p>
              {error && (
                <button 
                  onClick={() => setShowSetup(true)}
                  className={`px-6 py-2 rounded-full text-[10px] uppercase tracking-widest transition-all ${settings.theme === "dark" ? "bg-white/10 hover:bg-white/20" : "bg-neutral-900/10 hover:bg-neutral-900/20"}`}
                >
                  Reconfigurar Conta
                </button>
              )}
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Top HUD: Account Info */}
      {isConfigured && (
        <div 
          className={`absolute top-8 left-1/2 -translate-x-1/2 px-6 py-2.5 rounded-full backdrop-blur-2xl border flex items-center gap-4 shadow-xl z-20 ${settings.theme === "dark" ? "bg-white/5 border-white/10" : "bg-neutral-900/5 border-neutral-900/10"}`}
        >
          <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-orange-400 via-pink-500 to-purple-600 p-[1.5px]">
            {profileData.profilePictureUrl ? (
              <img 
                src={profileData.profilePictureUrl} 
                alt="Profile" 
                className="w-full h-full rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className={`w-full h-full rounded-full border-2 border-transparent ${settings.theme === "dark" ? "bg-neutral-900" : "bg-white"}`} />
            )}
          </div>
          <span className={`text-xs font-medium tracking-tight ${settings.theme === "dark" ? "text-white/90" : "text-neutral-900/90"}`}>
            @{profileData.username || activeMedia?.username || "instagram_feed"}
          </span>
          <span className={`w-px h-3 ${settings.theme === "dark" ? "bg-white/10" : "bg-neutral-900/10"}`} />
          {settings.customLogoUrl ? (
            <img 
              src={settings.customLogoUrl} 
              alt="Logo" 
              className="h-7 max-w-[180px] object-contain rounded-sm"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className={`text-[9px] uppercase tracking-[0.2em] font-light ${settings.theme === "dark" ? "text-white/30" : "text-neutral-900/30"}`}>Slideshow Live</span>
          )}
        </div>
      )}

      {/* Side Navigation Hitboxes */}
      <div className="absolute inset-y-0 left-0 w-24 group flex items-center justify-center z-20">
        <button onClick={handlePrev} className="opacity-0 group-hover:opacity-100 transition-opacity p-4 text-white/20 hover:text-white">
          <ChevronLeft className="w-10 h-10 stroke-[1]" />
        </button>
      </div>
      <div className="absolute inset-y-0 right-0 w-24 group flex items-center justify-center z-20">
        <button onClick={handleNext} className="opacity-0 group-hover:opacity-100 transition-opacity p-4 text-white/20 hover:text-white">
          <ChevronRight className="w-10 h-10 stroke-[1]" />
        </button>
      </div>

      {/* Bottom HUD: Controls & Progress */}
      <motion.div 
        animate={{ y: isControlsVisible ? 0 : 100, opacity: isControlsVisible ? 1 : 0 }}
        transition={{ duration: 0.3 }}
        className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-8 w-full max-w-lg px-8 z-20"
      >
        
        {/* Progress Line */}
        <div className={`w-full h-[1.5px] rounded-full overflow-hidden ${settings.theme === "dark" ? "bg-white/5" : "bg-neutral-900/5"}`}>
          <motion.div 
            className={`h-full ${settings.theme === "dark" ? "bg-white/40" : "bg-neutral-900/40"}`}
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Floating Controls */}
        <div className={`flex items-center gap-10 px-10 py-4 rounded-3xl backdrop-blur-3xl border shadow-2xl ${settings.theme === "dark" ? "bg-white/5 border-white/10" : "bg-neutral-900/5 border-neutral-900/10"}`}>
          <button onClick={handlePrev} className={`transition-colors ${settings.theme === "dark" ? "text-white/40 hover:text-white" : "text-neutral-900/40 hover:text-neutral-900"}`}>
            <ChevronLeft className="w-5 h-5" />
          </button>
          
          <button 
            onClick={() => setIsPlaying(!isPlaying)} 
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 ${settings.theme === "dark" ? "bg-white text-black hover:bg-neutral-200" : "bg-neutral-900 text-white hover:bg-neutral-700"}`}
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>

          <button onClick={handleNext} className={`transition-colors ${settings.theme === "dark" ? "text-white/40 hover:text-white" : "text-neutral-900/40 hover:text-neutral-900"}`}>
            <ChevronRight className="w-5 h-5" />
          </button>
          
          <div className={`w-px h-6 ${settings.theme === "dark" ? "bg-white/10" : "bg-neutral-900/10"}`} />

          <button 
            onClick={() => setShowSettings(true)}
            className={`flex flex-col items-center transition-colors ${settings.theme === "dark" ? "text-white/40 hover:text-white" : "text-neutral-900/40 hover:text-neutral-900"}`}
          >
            <span className="text-[8px] uppercase tracking-tighter mb-0.5 font-bold">Settings</span>
            <span className="text-[10px] font-mono">{settings.interval.toFixed(1)}s</span>
          </button>

          <div className={`w-px h-6 ${settings.theme === "dark" ? "bg-white/10" : "bg-neutral-900/10"}`} />

          <button 
            onClick={toggleFullscreen}
            className={`flex flex-col items-center transition-colors ${settings.theme === "dark" ? "text-white/40 hover:text-white" : "text-neutral-900/40 hover:text-neutral-900"}`}
            title={isFullscreen ? "Sair da Tela Cheia" : "Tela Cheia"}
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>
        </div>
      </motion.div>

      {/* Setup Modal (Initial Configuration) */}
      <AnimatePresence>
        {showSetup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-xl p-6"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className={`w-full max-w-md border p-10 rounded-3xl ${settings.theme === "dark" ? "bg-neutral-900 border-white/10" : "bg-neutral-50 border-neutral-900/10"}`}
            >
              <div className="mb-8 text-center">
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 ${settings.theme === "dark" ? "bg-white/5" : "bg-neutral-900/5"}`}>
                  <Maximize2 className={`w-8 h-8 ${settings.theme === "dark" ? "text-white/80" : "text-neutral-900/80"}`} />
                </div>
                <h2 className={`text-lg font-medium tracking-tight mb-2 ${settings.theme === "dark" ? "text-white" : "text-neutral-900"}`}>Configuração Inicial</h2>
                <p className={`text-sm font-light ${settings.theme === "dark" ? "text-white/40" : "text-neutral-900/40"}`}>Informe suas credenciais da API Graph do Instagram para começar o slideshow.</p>
              </div>

              <form onSubmit={handleSetupSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label className={`text-[10px] font-mono uppercase tracking-widest ml-1 ${settings.theme === "dark" ? "text-white/30" : "text-neutral-900/30"}`}>Instagram User ID</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 17841401..."
                    value={setupData.userId}
                    onChange={(e) => setSetupData({ ...setupData, userId: e.target.value })}
                    className={`w-full border rounded-xl px-5 py-4 text-sm focus:outline-none transition-colors select-text ${settings.theme === "dark" ? "bg-white/5 border-white/10 focus:border-white/30 text-white" : "bg-neutral-900/5 border-neutral-900/10 focus:border-neutral-900/30 text-neutral-900"}`}
                  />
                </div>

                <div className="space-y-2">
                  <label className={`text-[10px] font-mono uppercase tracking-widest ml-1 ${settings.theme === "dark" ? "text-white/30" : "text-neutral-900/30"}`}>Access Token</label>
                  <input
                    type="password"
                    required
                    placeholder="IGQV..."
                    value={setupData.accessToken}
                    onChange={(e) => setSetupData({ ...setupData, accessToken: e.target.value })}
                    className={`w-full border rounded-xl px-5 py-4 text-sm focus:outline-none transition-colors select-text ${settings.theme === "dark" ? "bg-white/5 border-white/10 focus:border-white/30 text-white" : "bg-neutral-900/5 border-neutral-900/10 focus:border-neutral-900/30 text-neutral-900"}`}
                  />
                </div>

                <button
                  type="submit"
                  className={`w-full py-4 font-bold text-xs uppercase tracking-widest rounded-xl transition-all active:scale-[0.98] mt-4 shadow-xl ${settings.theme === "dark" ? "bg-white text-black hover:bg-neutral-200" : "bg-neutral-900 text-white hover:bg-neutral-700"}`}
                >
                  Conectar e Iniciar
                </button>
              </form>
              
              <div className="mt-8 text-center">
                <p className={`text-[9px] uppercase tracking-[0.2em] leading-relaxed ${settings.theme === "dark" ? "text-white/20" : "text-neutral-900/20"}`}>
                  Essas informações serão armazenadas de forma segura no servidor<br />e não serão expostas publicamente.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Modal (Overlay) */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className={`w-full max-w-md border p-10 rounded-[40px] shadow-2xl ${settings.theme === "dark" ? "bg-neutral-900/90 border-white/10" : "bg-neutral-50/90 border-neutral-900/10"}`}
            >
              <h2 className={`text-xs font-bold tracking-[0.3em] uppercase mb-10 text-center ${settings.theme === "dark" ? "text-white opacity-80" : "text-neutral-900 opacity-80"}`}>Preferências</h2>
              
              <div className="space-y-6">
                <div className="space-y-3">
                  <div className="flex justify-between items-end">
                    <label className={`text-[10px] font-mono uppercase tracking-widest ${settings.theme === "dark" ? "text-white/30" : "text-neutral-900/30"}`}>Velocidade</label>
                    <span className={`text-xs font-mono ${settings.theme === "dark" ? "text-white/60" : "text-neutral-900/60"}`}>{settings.interval}s</span>
                  </div>
                  <input
                    type="range"
                    min="3"
                    max="60"
                    step="0.5"
                    value={settings.interval}
                    onChange={(e) => setSettings({ ...settings, interval: parseFloat(e.target.value) })}
                    className={`w-full h-1.5 rounded-full appearance-none cursor-pointer ${settings.theme === "dark" ? "bg-white/10 accent-white" : "bg-neutral-900/10 accent-neutral-900"}`}
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between items-end">
                    <label className={`text-[10px] font-mono uppercase tracking-widest ${settings.theme === "dark" ? "text-white/30" : "text-neutral-900/30"}`}>Sincronizar Feed</label>
                    <span className={`text-xs font-mono ${settings.theme === "dark" ? "text-white/60" : "text-neutral-900/60"}`}>{settings.syncInterval || 5} min</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="60"
                    step="1"
                    value={settings.syncInterval || 5}
                    onChange={(e) => setSettings({ ...settings, syncInterval: parseInt(e.target.value, 10) })}
                    className={`w-full h-1.5 rounded-full appearance-none cursor-pointer ${settings.theme === "dark" ? "bg-white/10 accent-white" : "bg-neutral-900/10 accent-neutral-900"}`}
                  />
                </div>

                <div className="space-y-3">
                  <label className={`text-[10px] font-mono uppercase tracking-widest ${settings.theme === "dark" ? "text-white/30" : "text-neutral-900/30"}`}>Ambiente</label>
                  <div className={`flex gap-2 p-1.5 rounded-2xl border ${settings.theme === "dark" ? "bg-black/40 border-white/5" : "bg-neutral-900/5 border-neutral-900/5"}`}>
                    <button
                      onClick={() => setSettings({ ...settings, theme: "dark" })}
                      className={`flex-1 py-3 text-[10px] uppercase tracking-[0.2em] rounded-xl transition-all ${settings.theme === "dark" ? "bg-white/10 text-white shadow-lg" : "text-neutral-900/30 hover:text-neutral-900/50"}`}
                    >
                      Dark Glass
                    </button>
                    <button
                      onClick={() => setSettings({ ...settings, theme: "light" })}
                      className={`flex-1 py-3 text-[10px] uppercase tracking-[0.2em] rounded-xl transition-all ${settings.theme === "light" ? "bg-neutral-900/10 text-neutral-900 shadow-lg" : "text-white/30 hover:text-white/50"}`}
                    >
                      Light Frost
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className={`text-[10px] font-mono uppercase tracking-widest ${settings.theme === "dark" ? "text-white/30" : "text-neutral-900/30"}`}>Imagem de Fundo (URL)</label>
                  <input
                    type="text"
                    placeholder="Cole o link da imagem de fundo..."
                    value={settings.backgroundImageUrl || ""}
                    onChange={(e) => setSettings({ ...settings, backgroundImageUrl: e.target.value })}
                    className={`w-full border rounded-xl px-4 py-2.5 text-xs focus:outline-none transition-colors select-text ${settings.theme === "dark" ? "bg-white/5 border-white/10 focus:border-white/30 text-white" : "bg-neutral-900/5 border-neutral-900/10 focus:border-neutral-900/30 text-neutral-900"}`}
                  />
                </div>

                <div className="space-y-3">
                  <label className={`text-[10px] font-mono uppercase tracking-widest ${settings.theme === "dark" ? "text-white/30" : "text-neutral-900/30"}`}>Logo Personalizada (URL)</label>
                  <input
                    type="text"
                    placeholder="Cole o link do logo personalizado..."
                    value={settings.customLogoUrl || ""}
                    onChange={(e) => setSettings({ ...settings, customLogoUrl: e.target.value })}
                    className={`w-full border rounded-xl px-4 py-2.5 text-xs focus:outline-none transition-colors select-text ${settings.theme === "dark" ? "bg-white/5 border-white/10 focus:border-white/30 text-white" : "bg-neutral-900/5 border-neutral-900/10 focus:border-neutral-900/30 text-neutral-900"}`}
                  />
                </div>
              </div>

              <div className="space-y-3 mt-10">
                <button
                  onClick={() => setShowSettings(false)}
                  className={`w-full py-4 text-[10px] font-bold uppercase tracking-[0.2em] rounded-2xl border transition-all ${settings.theme === "dark" ? "bg-white/10 hover:bg-white/20 text-white border-white/5" : "bg-neutral-900/5 hover:bg-neutral-900/10 text-neutral-900 border-neutral-900/5"}`}
                >
                  Voltar à Apresentação
                </button>
                
                <button
                  onClick={handleLogout}
                  className={`w-full py-3 text-[9px] uppercase tracking-[0.2em] transition-colors ${settings.theme === "dark" ? "text-white/20 hover:text-red-400/60" : "text-neutral-900/20 hover:text-red-600/60"}`}
                >
                  Trocar Conta
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Film Grain Noise */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.03] mix-blend-overlay bg-[url('https://grainy-gradients.vercel.app/noise.svg')]" />
    </div>
  );
}
