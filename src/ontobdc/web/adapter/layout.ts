import { applyTranslations, onLocaleChange } from '@/ontobdc/shared/plugin/i18n';
import { Config } from '@/ontobdc/shared/adapter/config';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { createAboutButton } from '@/ontobdc/shared/adapter/about-button';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { createFooterTools } from '@/ontobdc/shared/adapter/footer-tools';
import { createMessageBox } from '@/ontobdc/shared/adapter/message-box';
import { createLanguageSwitcher } from '@/ontobdc/shared/adapter/language';
import { createThemeSwitcher } from '@/ontobdc/shared/adapter/theme';
import { isMobile } from '@/ontobdc/shared/adapter/viewport';
import { mountPythonStatus } from '@/ontobdc/web/adapter/python-status';
import { mountUserStatus } from '@/ontobdc/web/adapter/user-status';
import '@/ontobdc/web/plugin/asset/ad-slot.css';

let disposePythonStatus: (() => void) | undefined;
let disposeUserStatus: (() => void) | undefined;
let removeMenuListener: (() => void) | undefined;
let removeLocaleListener: (() => void) | undefined;
let removeMessageBox: (() => void) | undefined;

/**
 * Renders the static shell: titlebar, activity bar, the pane frames that host
 * the explorer and the three Dockview instances, splitters and status bar.
 */
export function renderShell(app: HTMLElement): void {
  removeMenuListener?.();
  removeLocaleListener?.();
  removeMessageBox?.();
  disposePythonStatus?.();
  disposeUserStatus?.();
  const mobile = isMobile();
  const brand = Config.brand();
  const logo = Config.logo();
  document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute('href', logo);
  app.innerHTML = `
    <div class="shell${mobile ? ' mobile' : ''}">
      <header class="titlebar">
        <button class="menu-button" aria-expanded="false" data-i18n-title="nav.menu" data-i18n-aria-label="nav.menu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
        <span class="brand"><img class="brand-logo" src="${logo}" alt="" /><span>${brand.plain}<span class="brand-accent" style="color: ${brand.color}">${brand.colored}</span></span></span>
        <span class="container" data-i18n="titlebar.noWorkspace"></span>
      </header>
      <div class="workspace">
        <nav class="activitybar" data-i18n-aria-label="nav.primary">
          ${mobile ? `<button class="activity" data-action="upload" data-i18n-title="explorer.menu.upload" data-i18n-aria-label="explorer.menu.upload">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 16V4M7 9l5-5 5 5"/>
              <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>
            </svg>
          </button>` : ''}
          <button class="activity active" data-view="explorer" aria-pressed="true" data-i18n-title="nav.container" data-i18n-aria-label="nav.container">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M8 2h6l6 6v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/>
              <path d="M14 2v6h6M3 5v14a4 4 0 0 0 4 4h10"/>
            </svg>
          </button>
          <button class="activity" data-view="database" aria-pressed="false" data-i18n-title="nav.database" data-i18n-aria-label="nav.database">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 6.5 12 4l9 2.5-9 2.5Z"/>
              <path d="M3 11.5 12 14l9-2.5"/>
              <path d="M3 16.5 12 19l9-2.5"/>
            </svg>
          </button>
        </nav>
        ${mobile ? `<button class="activitybar-arrow" data-direction="left" hidden data-i18n-aria-label="nav.scrollLeft">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
        </button>
        <button class="activitybar-arrow" data-direction="right" hidden data-i18n-aria-label="nav.scrollRight">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
        </button>` : ''}
        <section class="pane explorer-pane" data-i18n-aria-label="pane.explorer">
          <div class="pane-header"><span class="explorer-pane-title" data-i18n="pane.explorer.header"></span><span></span></div>
          <div class="pane-body" id="explorer-host"></div>
        </section>
        <div class="splitter splitter-horizontal explorer" data-panel="explorer" data-direction="horizontal" role="separator" aria-orientation="vertical" tabindex="0"></div>
        <section class="pane surface-pane" data-i18n-aria-label="pane.home">
          <div class="pane-header"><span>SURFACE</span><span></span></div>
          <div class="pane-body">
            <main id="dockview" class="dockview-host"></main>
          </div>
        </section>
        <div class="splitter splitter-horizontal llm" data-panel="llm" data-direction="horizontal" role="separator" aria-orientation="vertical" tabindex="0"></div>
        <section class="pane llm-pane" data-i18n-aria-label="pane.assistant">
          <div class="pane-header"><span class="assistant-title" data-i18n="pane.assistant.header"></span><span></span></div>
          <div class="pane-body dockview-host" id="llm-host"></div>
          <div class="llm-footer"></div>
        </section>
        <div class="splitter splitter-vertical" data-panel="terminal" data-direction="vertical" role="separator" aria-orientation="horizontal" tabindex="0"></div>
        <section class="pane terminal-pane" data-i18n-aria-label="pane.bottom">
          <div class="bottom-strip">
            <div class="pane-body dockview-host" id="terminal-host"></div>
            <aside class="ad-slot" data-ad-slot="bottom-right" data-ad-state="house" data-i18n-aria-label="ad.house.label">
              <span class="ad-slot-text" data-i18n="ad.house.text"></span>
              <svg class="ad-slot-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 10v4a2 2 0 0 0 2 2h2l7 3V5L8 8H6a2 2 0 0 0-2 2Z"/>
                <path d="m8 16 1 4h3"/>
                <path d="M18 9.5a4 4 0 0 1 0 5"/>
                <path d="M20 7a7 7 0 0 1 0 10"/>
              </svg>
            </aside>
          </div>
        </section>
      </div>
      <footer class="statusbar">
        <span class="statusbar-left">
          <span class="statusbar-label" data-i18n="statusbar.workspace"></span>
          <span class="statusbar-permission" data-state="disconnected">
            <span class="statusbar-permission-dot" aria-hidden="true"></span>
            <span class="statusbar-permission-label" data-i18n="statusbar.permission.disconnected"></span>
          </span>
          <span class="statusbar-container-availability"></span>
        </span>
        <span id="user-status" hidden></span>
        <span id="version-status"></span>
      </footer>
    </div>
  `;
  applyTranslations(app);
  removeLocaleListener = onLocaleChange(() => applyTranslations(app));
  disposePythonStatus = mountPythonStatus(app.querySelector<HTMLElement>('.statusbar-left')!);
  disposeUserStatus = mountUserStatus(app.querySelector<HTMLElement>('#user-status')!);
  const titlebar = app.querySelector<HTMLElement>('.titlebar')!;
  const llmPane = app.querySelector<HTMLElement>('.llm-pane')!;
  const assistantHeader = llmPane.querySelector<HTMLElement>('.pane-header')!;
  const bottomStrip = app.querySelector<HTMLElement>('.bottom-strip')!;
  const adSlot = app.querySelector<HTMLElement>('.ad-slot')!;
  const container = app.querySelector<HTMLElement>('.container')!;
  const languageSwitcher = createLanguageSwitcher();
  const titlebarActions = document.createElement('div');
  titlebarActions.className = 'titlebar-actions';
  titlebarActions.append(languageSwitcher, createThemeSwitcher());
  app.querySelector<HTMLElement>('#version-status')!.append(createAboutButton());
  titlebar.append(titlebarActions);
  // The box of the message is under the assistant, on the desktop as on a phone: on a phone it is the last thing of the workspace,
  // and on the desktop it is between the conversation and the footer, where the tools of the addons are.
  const footer = llmPane.querySelector<HTMLElement>('.llm-footer')!;
  const messageBox = createMessageBox();
  removeMessageBox = messageBox.dispose;
  if (mobile) {
    footer.remove();
    app.querySelector<HTMLElement>('.workspace')!.append(messageBox.element);
  } else {
    footer.before(messageBox.element);
    footer.append(...createFooterTools());
  }

  // On a phone the container name goes into the assistant header and the ad slot below the assistant panel.
  if (mobile) {
    assistantHeader.prepend(container);
    llmPane.after(adSlot);
  } else {
    titlebar.insertBefore(container, titlebarActions);
    bottomStrip.append(adSlot);
  }

  // On a phone the menu is a drawer: the button opens it, and a tab that opens closes it.
  const shell = app.querySelector<HTMLElement>('.shell')!;
  const menuButton = app.querySelector<HTMLButtonElement>('.menu-button')!;
  const setMenu = (open: boolean): void => {
    shell.classList.toggle('menu-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
  };
  const toggleMenu = (): void => setMenu(!shell.classList.contains('menu-open'));
  menuButton.addEventListener('click', toggleMenu);
  // The first button of the menu is an action, not a view: it asks to upload files to the root of the container, as the menu of the files does.
  const uploadButton = app.querySelector<HTMLButtonElement>('.activity[data-action="upload"]');
  const requestUpload = (): void => {
    setMenu(false);
    eventBus.publish('presentation.explorer.file.upload.requested', 'menu', { path: '' });
  };
  uploadButton?.addEventListener('click', requestUpload);
  // There is nowhere to upload to until a container that can be written is open.
  const unsubscribeContainer: Array<() => void> = [];
  if (uploadButton) {
    const allowUpload = (): void => {
      uploadButton.disabled = !ContainerRepository.getInstance().get()?.folder;
    };
    allowUpload();
    // The repository took the container from these events before this: it was subscribed first.
    for (const type of ['presentation.container.local.opened', 'presentation.container.remote.opened', 'presentation.container.state.reported'] as const) {
      unsubscribeContainer.push(eventBus.subscribe(type, allowUpload));
    }
  }
  const unsubscribeOpened = eventBus.subscribe('presentation.main.panel.open.requested', () => setMenu(false));
  // The bar of the menu scrolls when it has more buttons than the screen: an arrow at each end shows that there are more, and
  // only while there are, and takes the bar one step to that side.
  const bar = app.querySelector<HTMLElement>('.activitybar')!;
  const arrows = [...app.querySelectorAll<HTMLButtonElement>('.activitybar-arrow')];
  const showArrows = (): void => {
    for (const arrow of arrows) {
      arrow.hidden = arrow.dataset.direction === 'left'
        ? bar.scrollLeft <= 1
        : bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 1;
    }
  };
  const stepBar = (direction: number) => (): void => bar.scrollBy({ left: direction * bar.clientWidth * 0.6, behavior: 'smooth' });
  const stepListeners = arrows.map((arrow) => {
    const step = stepBar(arrow.dataset.direction === 'left' ? -1 : 1);
    arrow.addEventListener('click', step);
    return (): void => arrow.removeEventListener('click', step);
  });
  bar.addEventListener('scroll', showArrows, { passive: true });
  const barObserver = new ResizeObserver(showArrows);
  barObserver.observe(bar);
  // Buttons the addons add change what there is to scroll.
  const buttonObserver = new MutationObserver(showArrows);
  buttonObserver.observe(bar, { childList: true });
  removeMenuListener = () => {
    stepListeners.forEach((stop) => stop());
    bar.removeEventListener('scroll', showArrows);
    barObserver.disconnect();
    buttonObserver.disconnect();
    menuButton.removeEventListener('click', toggleMenu);
    uploadButton?.removeEventListener('click', requestUpload);
    unsubscribeContainer.forEach((stop) => stop());
    unsubscribeOpened();
  };
  eventBus.publish('presentation.main.layout.loaded', 'layout');
}

if (import.meta.hot) import.meta.hot.dispose(() => {
  removeMenuListener?.();
  removeLocaleListener?.();
  removeMessageBox?.();
  disposePythonStatus?.();
  disposeUserStatus?.();
});
