//! Process-wide state shared by commands, menus, the tray and the daemon watcher.

use std::sync::{
    atomic::{AtomicBool, AtomicU32, Ordering},
    Mutex, MutexGuard, PoisonError,
};

use crate::{
    config::{ConfigError, ConfigStore, DaemonOrigin, DesktopConfig},
    daemon::DaemonStatus,
    talk::TalkKey,
    voice::{self, VoiceState, VoiceStatus},
    windows::voice_pill,
};

/// What the main window is currently showing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MainView {
    Onboarding,
    Daemon,
}

pub struct AppState {
    /// Fixed for the process lifetime: the IPC capability is granted to exactly this origin.
    pub origin: DaemonOrigin,
    store: ConfigStore,
    config: Mutex<DesktopConfig>,
    status: Mutex<Option<DaemonStatus>>,
    view: Mutex<MainView>,
    listening_paused: AtomicBool,
    pending_approvals: AtomicU32,
    voice: Mutex<VoiceStatus>,
    talk: Mutex<TalkKey>,
}

/// A poisoned lock only means another thread panicked mid-update; the data is still usable.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl AppState {
    pub fn new(origin: DaemonOrigin, store: ConfigStore, config: DesktopConfig) -> Self {
        Self {
            origin,
            store,
            config: Mutex::new(config),
            status: Mutex::new(None),
            view: Mutex::new(MainView::Onboarding),
            listening_paused: AtomicBool::new(false),
            pending_approvals: AtomicU32::new(0),
            voice: Mutex::new(VoiceStatus::default()),
            talk: Mutex::new(TalkKey::default()),
        }
    }

    pub fn config(&self) -> DesktopConfig {
        lock(&self.config).clone()
    }

    /// Applies `change` to the config and persists it.
    pub fn update_config(
        &self,
        change: impl FnOnce(&mut DesktopConfig),
    ) -> Result<(), ConfigError> {
        let mut guard = lock(&self.config);
        change(&mut guard);
        self.store.save(&guard)
    }

    pub fn status(&self) -> Option<DaemonStatus> {
        lock(&self.status).clone()
    }

    /// Stores the new status; returns true if it differs from the previous one.
    pub fn replace_status(&self, status: DaemonStatus) -> bool {
        let mut guard = lock(&self.status);
        let changed = guard.as_ref() != Some(&status);
        *guard = Some(status);
        changed
    }

    pub fn is_daemon_reachable(&self) -> bool {
        lock(&self.status).as_ref().is_some_and(|s| s.reachable)
    }

    pub fn view(&self) -> MainView {
        *lock(&self.view)
    }

    pub fn set_view(&self, view: MainView) {
        *lock(&self.view) = view;
    }

    pub fn listening_paused(&self) -> bool {
        self.listening_paused.load(Ordering::Relaxed)
    }

    /// Flips the flag and returns the new value.
    pub fn toggle_listening_paused(&self) -> bool {
        !self.listening_paused.fetch_xor(true, Ordering::Relaxed)
    }

    pub fn pending_approvals(&self) -> u32 {
        self.pending_approvals.load(Ordering::Relaxed)
    }

    pub fn set_pending_approvals(&self, count: u32) {
        self.pending_approvals.store(count, Ordering::Relaxed);
    }

    pub fn voice_state(&self) -> VoiceState {
        lock(&self.voice).state
    }

    /// Label of the window that set the current voice state (None while off).
    pub fn voice_owner(&self) -> Option<String> {
        lock(&self.voice).owner.clone()
    }

    /// Runs `f` on the talk key's state machine under its lock.
    pub fn talk_key<T>(&self, f: impl FnOnce(&mut TalkKey) -> T) -> T {
        f(&mut lock(&self.talk))
    }

    /// Applies a voice state request from window `from`; returns the new state if it changed.
    pub fn request_voice_state(&self, from: &str, requested: VoiceState) -> Option<VoiceState> {
        let mut guard = lock(&self.voice);
        let next = voice::transition(&guard, from, voice_pill::LABEL, requested)?;
        let state = next.state;
        *guard = next;
        Some(state)
    }
}
