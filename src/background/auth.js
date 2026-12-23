export async function signInWithGoogle() {
  const token = await new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError || !token) {
        reject(new Error(chrome.runtime.lastError?.message ?? "Auth cancelled"));
      } else {
        resolve(token);
      }
    });
  });

  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch user info");

  const { sub, email } = await res.json();
  const user = { id: sub, email: email ?? "" };

  await new Promise((resolve) => {
    chrome.storage.local.set({ cr_user: user }, resolve);
  });

  return { token, user };
}

export async function signOut() {
  const { token } = await getToken();
  if (token) {
    await new Promise((resolve) => {
      chrome.identity.removeCachedAuthToken({ token }, resolve);
    });
  }
  return new Promise((resolve) => {
    chrome.storage.local.remove(["cr_user", "cr_is_new_user", "cr_daily", "cr_daily_qna", "cr_recent_searches", "cr_words_simplified"], resolve);
  });
}

export function getToken() {
  return new Promise((resolve) => {
    chrome.identity.getAuthToken({ interactive: false }, (token) => {
      if (chrome.runtime.lastError || !token) {
        resolve({ token: null });
      } else {
        resolve({ token });
      }
    });
  });
}

export async function refreshToken(oldToken) {
  await new Promise((resolve) => chrome.identity.removeCachedAuthToken({ token: oldToken }, resolve));
  return new Promise((resolve) => {
    chrome.identity.getAuthToken({ interactive: false }, (token) => {
      resolve(chrome.runtime.lastError ? null : (token ?? null));
    });
  });
}
