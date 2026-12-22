import {
  autoReconnectWallet,
  connectWallet,
  detectWallets,
  disconnectWallet,
  onWalletChange,
  shortenAddress,
} from '../lib/wallet';

// Shared site chrome interactions (theme toggle + mobile nav + real wallet dialog).
// Guards prevent duplicate listeners if a page also imports its own script.
const applyTheme = (theme: 'light' | 'dark') => {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#ffffff');
  document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(theme === 'dark'));
  });
};

const currentTheme =
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
applyTheme(currentTheme);

document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]').forEach((btn) => {
  if (btn.dataset.chromeBound) return;
  btn.dataset.chromeBound = 'true';
  btn.addEventListener('click', () => {
    const next =
      document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      localStorage.setItem('stm:theme', next);
    } catch {
      // ignore storage errors in restricted contexts
    }
  });
});

const walletDialog = document.querySelector<HTMLDialogElement>('#wallet-dialog');
const walletList = document.querySelector<HTMLElement>('#wallet-list');
const walletStatus = document.querySelector<HTMLElement>('#wallet-status');
const connectedPanel = document.querySelector<HTMLElement>('#wallet-connected-panel');
const connectedAddress = document.querySelector<HTMLElement>('#wallet-connected-address');
const disconnectBtn = document.querySelector<HTMLButtonElement>('#wallet-disconnect-btn');

const setWalletStatus = (text: string, isError = false) => {
  if (!walletStatus) return;
  walletStatus.textContent = text;
  walletStatus.classList.toggle('is-error', isError);
  walletStatus.hidden = !text;
};

const renderWalletOptions = () => {
  if (!walletList) return;
  walletList.replaceChildren();
  const wallets = detectWallets();
  if (wallets.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'wallet-empty-note';
    empty.textContent =
      'No Solana browser wallet detected. Install Phantom or Solflare to connect.';
    walletList.append(empty);
    return;
  }

  for (const wallet of wallets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wallet-option-btn';
    btn.textContent = `Connect ${wallet.name}`;
    btn.addEventListener('click', async () => {
      setWalletStatus(`Connecting to ${wallet.name}...`);
      try {
        await connectWallet(wallet);
        setWalletStatus(`Connected to ${wallet.name}.`);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Wallet connection was rejected.';
        setWalletStatus(msg, true);
      }
    });
    walletList.append(btn);
  }
};

onWalletChange((state) => {
  document.querySelectorAll<HTMLButtonElement>('[data-wallet]').forEach((btn) => {
    const label = btn.querySelector('span');
    if (state) {
      if (label) label.textContent = shortenAddress(state.address);
      btn.setAttribute('aria-label', `Connected wallet ${state.address}`);
      btn.classList.add('is-connected');
    } else {
      if (label) label.textContent = 'Connect wallet';
      btn.setAttribute('aria-label', 'Connect wallet');
      btn.classList.remove('is-connected');
    }
  });

  if (connectedPanel && connectedAddress && walletList) {
    if (state) {
      connectedAddress.textContent = `${state.walletName} · ${shortenAddress(state.address)}`;
      connectedPanel.hidden = false;
      walletList.hidden = true;
    } else {
      connectedPanel.hidden = true;
      walletList.hidden = false;
      renderWalletOptions();
    }
  }
});

disconnectBtn?.addEventListener('click', async () => {
  await disconnectWallet();
  setWalletStatus('Wallet disconnected.');
});

if (walletDialog && !walletDialog.dataset.chromeBound) {
  walletDialog.dataset.chromeBound = 'true';
  document.querySelectorAll('[data-wallet]').forEach((button) => {
    button.addEventListener('click', () => {
      setWalletStatus('');
      renderWalletOptions();
      walletDialog.showModal();
    });
  });
  walletDialog.addEventListener('click', (event) => {
    if (event.target !== walletDialog) return;
    const rect = walletDialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) {
      walletDialog.close();
    }
  });
}

document.querySelectorAll<HTMLButtonElement>('.close-dialog').forEach((button) => {
  if (button.dataset.chromeBound) return;
  button.dataset.chromeBound = 'true';
  button.addEventListener('click', () => button.closest('dialog')?.close());
});

const menu = document.querySelector<HTMLButtonElement>('.menu-button');
const mobileNav = document.querySelector<HTMLElement>('#mobile-nav');
if (menu && mobileNav && !menu.dataset.chromeBound) {
  menu.dataset.chromeBound = 'true';
  const closeMenu = () => {
    mobileNav.hidden = true;
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-label', 'Open navigation');
  };
  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    mobileNav.hidden = !open;
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  });
  mobileNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', closeMenu);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });
  matchMedia('(min-width: 981px)').addEventListener('change', (event) => {
    if (event.matches) closeMenu();
  });
}

const win = window as unknown as { __stmAutoReconnect?: boolean };
if (!win.__stmAutoReconnect) {
  win.__stmAutoReconnect = true;
  void autoReconnectWallet();
}

export {};
