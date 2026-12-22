/**
 * Trigverse 67 - ส่วนกลางสำหรับคุยกับ Google Sheet
 * ทุกหน้าเรียกใช้ไฟล์นี้ร่วมกัน ถ้าลิงก์ /exec เปลี่ยน แก้ที่นี่ที่เดียว
 */
const API_URL = 'https://script.google.com/macros/s/AKfycbyTU-2gc1CS8gMlW7xY1zro4sXicIOkub6UX_DvmFMyQhIdSccFMJcrWY_mYpTXpwJu/exec';

const LOGIN_PAGE = 'Trigverse login.html';
const TOKEN_KEY = 'trigverse_token';
const USER_KEY = 'trigverse_user';
const LOGGED_IN_KEY = 'trigverse_logged_in';

/** ส่งคำขอไปที่ Google Sheet แล้วคืนผลลัพธ์ ถ้าไม่สำเร็จจะโยน Error */
async function callApi(action, data = {}) {
  let result;
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      body: new URLSearchParams({ action, token: localStorage.getItem(TOKEN_KEY) || '', ...data })
    });
    result = await response.json();
  } catch (error) {
    console.error(error);
    throw new Error('เชื่อมต่อระบบไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่');
  }

  if (!result.ok) {
    const error = new Error(result.message);
    error.code = result.code;
    throw error;
  }
  return result;
}

function isLoggedIn() {
  return Boolean(localStorage.getItem(TOKEN_KEY) && localStorage.getItem(USER_KEY));
}

function getCurrentUser() {
  return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
}

/** ชื่อช่องเก็บเซฟเกม ผูกกับรหัสบัญชี เปลี่ยนชื่อผู้ใช้แล้วเซฟจึงไม่หาย */
function getGameKey(accountId) {
  return `trigverse_game_${accountId}`;
}

function getRevisionKey(accountId) {
  return `trigverse_revision_${accountId}`;
}

/** เก็บข้อมูลบัญชีลงเครื่องนี้ และเลือกเซฟเกมที่ใหม่กว่า */
function storeAccount({ user, gameSave, revision }) {
  const gameKey = getGameKey(user.id);
  const revisionKey = getRevisionKey(user.id);
  const localSave = localStorage.getItem(gameKey);
  const isSameRevision = localStorage.getItem(revisionKey) === String(revision);

  // เซฟในเครื่องนี้ต่อยอดจากเซฟล่าสุดบนชีต จึงใช้ของเครื่องนี้ต่อ
  if (!(localSave && isSameRevision)) {
    // เซฟจากระบบเดิมที่ผูกกับชื่อผู้ใช้ ย้ายมาให้ครั้งแรกครั้งเดียว
    const oldKey = getGameKey(user.username);
    const oldSave = revision === 0 ? localStorage.getItem(oldKey) : null;
    const save = gameSave || oldSave;

    if (save) {
      localStorage.setItem(gameKey, save);
    } else {
      localStorage.removeItem(gameKey);
    }
    if (oldSave) {
      localStorage.removeItem(oldKey);
    }
  }

  localStorage.setItem(revisionKey, String(revision));
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

async function loginAccount(username, password) {
  const result = await callApi('login', { username, password });
  localStorage.setItem(TOKEN_KEY, result.token);
  localStorage.setItem(LOGGED_IN_KEY, 'true');
  storeAccount(result);
}

function clearLogin() {
  [TOKEN_KEY, USER_KEY, LOGGED_IN_KEY].forEach((key) => localStorage.removeItem(key));
}

/** ถ้าบัญชีถูกล็อกอินที่เครื่องอื่น ให้กลับไปหน้าเข้าสู่ระบบ คืนค่า true เมื่อจัดการแล้ว */
function handleSessionExpired(error) {
  if (error.code !== 'SESSION_EXPIRED') {
    return false;
  }
  clearLogin();
  alert(error.message);
  window.location.href = LOGIN_PAGE;
  return true;
}

/** ส่งเซฟเกมขึ้นชีต ส่งค่าว่างเมื่อต้องการลบเซฟ */
async function uploadGame(accountId, gameSave) {
  const { revision } = await callApi('saveGame', { gameSave });
  localStorage.setItem(getRevisionKey(accountId), String(revision));
}

/** ส่งเซฟแบบไม่รอคำตอบ ใช้ตอนผู้เล่นปิดหรือสลับหน้าเว็บ */
function uploadGameOnLeave(gameSave) {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    navigator.sendBeacon(API_URL, new URLSearchParams({ action: 'saveGame', token, gameSave }));
  }
}

/** ล็อกปุ่มระหว่างรอ กันการกดซ้ำ */
async function withBusyButton(button, busyText, task) {
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = busyText;
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}
