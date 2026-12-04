//! Startup sequence: settings -> state -> IPC grant -> windows, menus, shortcut -> watcher.

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_deep_link::DeepLinkExt;

use crate::{
    actions::{self, Action},
    config::{resolve_origin, ConfigStore, DAEMON_URL_ENV},
    deep_link::{self, DeepLink},
    ipc_scope, menu,
    pairing::pair_url,
    shortcuts,
    state::AppState,
    tray, watcher,
    windows::main_window,
};

pub fn run<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let store = ConfigStore::new(app.path().app_config_dir()?);
    let config = store.load();
    let origin = resolve_origin(&config, std::env::var(DAEMON_URL_ENV).ok());
    ipc_scope::grant_all(app, &origin)?;
    app.manage(AppState::new(origin, store, config));

    main_window::create(app)?;
    menu::install(app)?;
    tray::create(app)?;
    shortcuts::register(app);
    listen_for_deep_links(app);
    watcher::start(app.clone());
    Ok(())
}

fn listen_for_deep_links<R: Runtime>(app: &AppHandle<R>) {
    #[cfg(any(target_os = "linux", windows))]
    if let Err(err) = app.deep_link().register_all() {
        log::warn!("could not register jarvis:// links: {err}");
    }
    if let Ok(Some(urls)) = app.deep_link().get_current() {
        urls.iter().for_each(|url| handle_deep_link(app, url));
    }
    let handle = app.clone();
    app.deep_link().on_open_url(move |event| {
        event
            .urls()
            .iter()
            .for_each(|url| handle_deep_link(&handle, url));
    });
}

fn handle_deep_link<R: Runtime>(app: &AppHandle<R>, url: &url::Url) {
    match deep_link::parse(url) {
        Ok(DeepLink::Open) => actions::perform(app, Action::ShowMain),
        Ok(DeepLink::Command) => actions::perform(app, Action::NewCommand),
        Ok(DeepLink::Pair(code)) => {
            let state = app.state::<AppState>();
            if let Err(err) = state.update_config(|c| c.onboarded = true) {
                log::warn!("could not save onboarding state: {err}");
            }
            main_window::show_daemon_url(app, pair_url(&state.origin, &code));
            main_window::show(app);
        }
        Err(err) => log::warn!("ignoring deep link {url}: {err:?}"),
    }
}
