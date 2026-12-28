let allFoods = [];
let cart = [];
let currentCategory = 'All';
let searchQuery = '';

let orderMode = null; // 'dine-in' | 'take-out'
let assignedTable = null;
let pendingFoodId = null;
let standbyTimer = null;
let queueChannel = null;
let hasPlacedOrderInSession = false;

const CART_STORAGE_KEY = 'full_appetite_cart';
const DEVICE_ID_KEY = 'full_appetite_device_id';
const SESSION_ID_KEY = 'full_appetite_visit_session_id';
const MODE_STORAGE_KEY = 'full_appetite_order_mode';
const TABLE_STORAGE_KEY = 'full_appetite_assigned_table';
const CUSTOMER_NAME_KEY = 'full_appetite_customer_name';

const menuGrid = document.getElementById('menu-grid');
const cartDrawer = document.getElementById('cart-drawer');
const cartItemsEl = document.getElementById('cart-items');
const cartCountEl = document.getElementById('cart-count');
const cartTotalEl = document.getElementById('cart-total');
const searchInput = document.getElementById('search-input');
const cartBtn = document.getElementById('cart-btn');
const clearCartBtn = document.getElementById('clear-cart-btn');

const modeModal = document.getElementById('mode-modal');
const chooseDineInBtn = document.getElementById('choose-dine-in');
const chooseTakeOutBtn = document.getElementById('choose-take-out');
const standbyBanner = document.getElementById('standby-banner');
const standbyText = document.getElementById('standby-text');
const orderModeSummary = document.getElementById('order-mode-summary');

const custNameEl = document.getElementById('cust-name');
const custPaymentEl = document.getElementById('cust-payment');
const myOrdersPanel = document.getElementById('my-orders-panel');
const orderToast = document.getElementById('order-toast');
const toastViewBtn = document.getElementById('toast-view-btn');

let toastTimer = null;
let cartGlowTimer = null;

function generateUuid() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = generateUuid();
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function getVisitSessionId() {
  let id = localStorage.getItem(SESSION_ID_KEY);
  if (!id) {
    id = generateUuid();
    localStorage.setItem(SESSION_ID_KEY, id);
  }
  return id;
}

function getSavedCustomerName() {
  return (localStorage.getItem(CUSTOMER_NAME_KEY) || '').trim();
}

function isRepeatDineInOrder() {
  return orderMode === 'dine-in' && Boolean(assignedTable) && Boolean(getSavedCustomerName());
}

function syncCustomerNameLock() {
  if (!custNameEl) return;
  const savedName = getSavedCustomerName();
  const isRepeat = isRepeatDineInOrder();

  if (savedName && !custNameEl.value) {
    custNameEl.value = savedName;
  }

  custNameEl.required = !isRepeat;
  custNameEl.style.display = isRepeat ? 'none' : '';
}

function saveSessionState() {
  if (orderMode) localStorage.setItem(MODE_STORAGE_KEY, orderMode);
  else localStorage.removeItem(MODE_STORAGE_KEY);

  if (assignedTable) localStorage.setItem(TABLE_STORAGE_KEY, String(assignedTable));
  else localStorage.removeItem(TABLE_STORAGE_KEY);
}

function loadSessionState() {
  orderMode = localStorage.getItem(MODE_STORAGE_KEY) || null;
  assignedTable = localStorage.getItem(TABLE_STORAGE_KEY) || null;
  updateModeSummary();
  syncCustomerNameLock();
}

function updateModeSummary() {
  if (!orderModeSummary) return;
  if (orderMode === 'take-out') {
    orderModeSummary.textContent = 'Mode: Take-Out';
  } else if (orderMode === 'dine-in' && assignedTable) {
    const savedName = getSavedCustomerName();
    orderModeSummary.textContent = savedName
      ? `Mode: Dine-In • Table ${assignedTable} • ${savedName}`
      : `Mode: Dine-In • Table ${assignedTable}`;
  } else if (orderMode === 'dine-in') {
    orderModeSummary.textContent = 'Mode: Dine-In • Waiting for table...';
  } else {
    orderModeSummary.textContent = 'Mode: Not selected';
  }
}

function setStandbyUI(message) {
  if (!standbyBanner || !standbyText) return;
  if (!message) {
    standbyBanner.style.display = 'none';
    return;
  }
  standbyText.textContent = message;
  standbyBanner.style.display = 'block';
}

cartBtn.addEventListener('click', () => {
  syncCustomerNameLock();
  cartDrawer.classList.add('open');
});

document.getElementById('close-cart').addEventListener('click', () => {
  cartDrawer.classList.remove('open');
});

searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value.trim().toLowerCase();
  renderMenu();
});

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCategory = btn.dataset.category;
    renderMenu();
  });
});

function focusMyOrdersPanel() {
  if (!myOrdersPanel) return;
  myOrdersPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const card = myOrdersPanel.querySelector('.panel-card') || myOrdersPanel;
  card.classList.remove('order-highlight');
  void card.offsetWidth;
  card.classList.add('order-highlight');
  if (orderToast) orderToast.classList.remove('show');
}

if (toastViewBtn) {
  toastViewBtn.addEventListener('click', focusMyOrdersPanel);
}

function showOrderPlacedCue(orderId, modeLabel) {
  if (!orderToast) return;
  orderToast.querySelector('span').textContent =
    `Order #${orderId} placed (${modeLabel})! Tap to view.`;
  orderToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    orderToast.classList.remove('show');
  }, 8000);
}

function glowCartOnAdd() {
  if (!cartBtn) return;

  clearTimeout(cartGlowTimer);
  cartBtn.classList.remove('order-glow');
  void cartBtn.offsetWidth;
  cartBtn.classList.add('order-glow');

  if (typeof cartBtn.animate === 'function') {
    cartBtn.animate(
      [
        {
          backgroundColor: '#fef08a',
          color: '#2b1d16',
          boxShadow: '0 0 0 0 rgba(254, 240, 138, 1), 0 0 20px rgba(245, 158, 11, 0.95)',
          transform: 'scale(1.08)'
        },
        {
          backgroundColor: '#f59e0b',
          color: '#3e2723',
          boxShadow: '0 0 0 12px rgba(254, 240, 138, 0), 0 0 0 rgba(245, 158, 11, 0)',
          transform: 'scale(1)'
        }
      ],
      {
        duration: 650,
        iterations: 1,
        easing: 'ease-out'
      }
    );
  }

  cartGlowTimer = setTimeout(() => {
    cartBtn.classList.remove('order-glow');
  }, 750);
}

function openModeModal(foodId) {
  pendingFoodId = foodId;
  if (cartDrawer) cartDrawer.classList.remove('open');
  if (modeModal) modeModal.style.display = 'flex';
}

function closeModeModal() {
  if (modeModal) modeModal.style.display = 'none';
}

if (chooseTakeOutBtn) {
  chooseTakeOutBtn.addEventListener('click', () => {
    getVisitSessionId();
    orderMode = 'take-out';
    assignedTable = null;
    stopStandbyPolling();
    saveSessionState();
    updateModeSummary();
    syncCustomerNameLock();
    setStandbyUI(null);
    closeModeModal();

    if (pendingFoodId !== null) {
      const id = pendingFoodId;
      pendingFoodId = null;
      commitItemToCart(id);
      cartDrawer.classList.add('open');
    }
  });
}

if (chooseDineInBtn) {
  chooseDineInBtn.addEventListener('click', async () => {
    getVisitSessionId();
    orderMode = 'dine-in';
    saveSessionState();
    updateModeSummary();
    syncCustomerNameLock();
    closeModeModal();

    const result = await requestDineInTableFIFO();
    if (result?.state === 'assigned') {
      if (pendingFoodId !== null) {
        const id = pendingFoodId;
        pendingFoodId = null;
        commitItemToCart(id);
      }
      cartDrawer.classList.add('open');
    }
  });
}

async function requestDineInTableFIFO() {
  const { data, error } = await db.rpc('request_dine_in_table', {
    p_device_id: getDeviceId(),
    p_customer_name: custNameEl?.value?.trim() || getSavedCustomerName() || null
  });

  if (error) {
    console.error(error);
    return null;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;

  if (row.state === 'assigned' && row.table_number) {
    const wasWaiting = Boolean(standbyTimer);
    assignedTable = String(row.table_number);
    saveSessionState();
    updateModeSummary();
    syncCustomerNameLock();
    stopStandbyPolling();

    if (wasWaiting) {
      setStandbyUI(`Table ${assignedTable} is now ready!`);
      cartDrawer.classList.add('open');
      setTimeout(() => setStandbyUI(null), 5000);
    } else {
      setStandbyUI(null);
    }
    return row;
  }

  assignedTable = null;
  saveSessionState();
  updateModeSummary();
  syncCustomerNameLock();
  setStandbyUI(
    `No tables available right now — please standby (Queue #${row.queue_position || 1}).`
  );
  startStandbyPolling();
  return row;
}

function startStandbyPolling() {
  if (standbyTimer) return;
  standbyTimer = setInterval(async () => {
    if (orderMode !== 'dine-in' || assignedTable) {
      stopStandbyPolling();
      return;
    }
    await requestDineInTableFIFO();
  }, 4000);
}

function stopStandbyPolling() {
  if (standbyTimer) {
    clearInterval(standbyTimer);
    standbyTimer = null;
  }
}

function subscribeQueueRealtime() {
  if (queueChannel) db.removeChannel(queueChannel);
  queueChannel = db
    .channel('device-table-queue')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      () => {
        if (orderMode === 'dine-in' && !assignedTable) {
          requestDineInTableFIFO();
        }
        loadMyOrders();
      }
    )
    .subscribe();
}

function loadSavedCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    cart = raw ? JSON.parse(raw) : [];
  } catch {
    cart = [];
  }
}

function saveCart() {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
}

function syncClearCartButton() {
  if (!clearCartBtn) return;
  clearCartBtn.disabled = cart.length === 0;
}

async function resetModeForFirstOrderIfNeeded() {
  if (hasPlacedOrderInSession) return;
  if (!orderMode && !assignedTable) return;

  const hadAssignedTable = Boolean(assignedTable);
  stopStandbyPolling();
  orderMode = null;
  assignedTable = null;
  pendingFoodId = null;
  localStorage.removeItem(CUSTOMER_NAME_KEY);
  if (custNameEl) custNameEl.value = '';
  saveSessionState();
  updateModeSummary();
  syncCustomerNameLock();
  setStandbyUI(null);

  if (hadAssignedTable) {
    try {
      await db.rpc('leave_dine_in_table', { p_device_id: getDeviceId() });
    } catch (err) {
      console.error(err);
    }
  }

  openModeModal(null);
}

async function clearCart() {
  if (cart.length === 0) return;
  if (!confirm('Clear all items from your current cart?')) return;
  cart = [];
  pendingFoodId = null;
  saveCart();
  updateCart();
  await resetModeForFirstOrderIfNeeded();
}

if (clearCartBtn) {
  clearCartBtn.addEventListener('click', clearCart);
}

async function leaveTable() {
  stopStandbyPolling();
  pendingFoodId = null;
  closeModeModal();
  await db.rpc('leave_dine_in_table', { p_device_id: getDeviceId() });
  orderMode = null;
  assignedTable = null;
  hasPlacedOrderInSession = false;
  cart = [];
  localStorage.removeItem(CUSTOMER_NAME_KEY);
  if (custNameEl) custNameEl.value = '';
  localStorage.setItem(SESSION_ID_KEY, generateUuid());
  saveSessionState();
  saveCart();
  location.reload();
}

function formatOrderStatus(status) {
  const raw = String(status || '').trim();
  const normalized = raw.toLowerCase().replace(/[_-]+/g, ' ');
  if (normalized === 'out for delivery') return 'Ready to Serve';
  return raw || 'Pending';
}

function statusClassName(status) {
  return formatOrderStatus(status)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function loadMyOrders() {
  if (!myOrdersPanel) return;

  const sessionId = localStorage.getItem(SESSION_ID_KEY);
  if (!sessionId) {
    hasPlacedOrderInSession = false;
    myOrdersPanel.innerHTML = '';
    return;
  }

  const { data, error } = await db.rpc('get_device_orders', {
    p_device_id: getDeviceId(),
    p_session_id: sessionId
  });

  if (error) {
    console.error(error);
    return;
  }

  const rawOrders = data || [];
  const orders = rawOrders.filter(o => {
    if (o.order_type === 'take-out') {
      const status = String(o.status || '').trim().toLowerCase();
      return status !== 'delivered' && status !== 'cancelled';
    }
    return true;
  });

  hasPlacedOrderInSession = orders.length > 0;

  if (orders.length === 0 && !assignedTable) {
    myOrdersPanel.innerHTML = '';
    return;
  }

  const savedName = getSavedCustomerName();
  const headerBadge = assignedTable
    ? `Table ${assignedTable}${savedName ? ` • ${savedName}` : ''} (Locked until Leave Table)`
    : (orderMode === 'take-out' ? 'Take-Out' : 'Current Visit');

  myOrdersPanel.innerHTML = `
    <div class="panel-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <h3>My Orders — ${headerBadge}</h3>
        ${assignedTable ? '<button type="button" class="small-btn danger" onclick="leaveTable()">Leave Table</button>' : ''}
      </div>
      ${orders.map(o => {
        const displayStatus = formatOrderStatus(o.status);
        return `
          <div class="order-card">
            <strong>Order #${o.id}</strong> •
            <span>${o.order_type === 'dine-in' ? `Table ${o.table_number}` : 'Take-Out'}</span> •
            <span class="status-badge ${statusClassName(o.status)}">${displayStatus}</span>
            <div>Total: ₱${Number(o.total_amount).toFixed(2)}</div>
          </div>
        `;
      }).join('') || '<p class="empty-msg">No orders placed in this visit yet.</p>'}
    </div>
  `;
}

async function loadFoods() {
  const { data, error } = await db
    .from('foods')
    .select('*')
    .eq('is_available', true)
    .order('name');

  if (error) {
    console.error(error);
    menuGrid.innerHTML = '<p class="empty-msg">Could not load menu. Check your Supabase connection.</p>';
    return;
  }

  allFoods = data || [];
  renderMenu();
}

function renderMenu() {
  const filtered = allFoods.filter(item => {
    const matchCategory = currentCategory === 'All' || item.category === currentCategory;
    const matchSearch =
      item.name.toLowerCase().includes(searchQuery) ||
      (item.description || '').toLowerCase().includes(searchQuery);
    return matchCategory && matchSearch;
  });

  if (filtered.length === 0) {
    menuGrid.innerHTML = '<p class="empty-msg">No dishes match your search.</p>';
    return;
  }

  menuGrid.innerHTML = filtered.map(food => `
    <div class="food-card">
      <img src="${food.image_url || 'https://placehold.co/600x400?text=Full+Appetite'}" alt="${food.name}">
      <div class="food-info">
        <span class="cat-badge">${food.category}</span>
        <h3>${food.name}</h3>
        <p>${food.description || ''}</p>
        <div class="food-bottom">
          <span class="price">₱${Number(food.price).toFixed(2)}</span>
          <button class="add-btn" onclick="addToCart(${food.id})">+ Add</button>
        </div>
      </div>
    </div>
  `).join('');
}

function commitItemToCart(foodId) {
  const food = allFoods.find(f => f.id === foodId);
  if (!food) return;

  const existing = cart.find(item => item.id === foodId);
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({ ...food, quantity: 1 });
  }

  saveCart();
  updateCart();
  glowCartOnAdd();
}

async function addToCart(foodId) {
  if (!orderMode) {
    openModeModal(foodId);
    return;
  }

  if (orderMode === 'dine-in' && !assignedTable) {
    const result = await requestDineInTableFIFO();
    if (result?.state !== 'assigned') return;
  }

  commitItemToCart(foodId);
}

async function changeQty(foodId, delta) {
  const item = cart.find(i => i.id === foodId);
  if (!item) return;

  item.quantity += delta;
  if (item.quantity <= 0) {
    cart = cart.filter(i => i.id !== foodId);
  }

  saveCart();
  updateCart();

  if (cart.length === 0) {
    await resetModeForFirstOrderIfNeeded();
  }
}

function updateCart() {
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (cartCountEl) cartCountEl.textContent = totalCount;
  cartTotalEl.textContent = totalAmount.toFixed(2);
  syncClearCartButton();

  cartItemsEl.innerHTML = cart.length === 0
    ? '<p>Your cart is empty.</p>'
    : cart.map(item => `
      <div class="cart-item">
        <div>
          <strong>${item.name}</strong><br>
          <span>₱${(item.price * item.quantity).toFixed(2)}</span>
        </div>
        <div class="qty-controls">
          <button type="button" onclick="changeQty(${item.id}, -1)">-</button>
          <span>${item.quantity}</span>
          <button type="button" onclick="changeQty(${item.id}, 1)">+</button>
        </div>
      </div>
    `).join('');
}

document.getElementById('checkout-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (cart.length === 0) {
    alert('Please add food to your cart first.');
    return;
  }

  if (!orderMode) {
    openModeModal(null);
    return;
  }

  if (orderMode === 'dine-in' && !assignedTable) {
    const result = await requestDineInTableFIFO();
    if (result?.state !== 'assigned') {
      alert('No tables available right now — please standby.');
      return;
    }
  }

  const isRepeat = isRepeatDineInOrder();
  const customerName = isRepeat
    ? getSavedCustomerName()
    : custNameEl.value.trim();

  if (!customerName) {
    alert('Please enter your name.');
    custNameEl.focus();
    return;
  }

  const paymentMethod = custPaymentEl.value;
  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const sessionId = getVisitSessionId();

  const { data: orderRows, error: orderError } = await db.rpc('create_customer_order', {
    p_order_type: orderMode,
    p_customer_name: customerName,
    p_table_number: assignedTable,
    p_payment_method: paymentMethod,
    p_total_amount: totalAmount,
    p_device_id: getDeviceId(),
    p_session_id: sessionId
  });

  const orderData = Array.isArray(orderRows) ? orderRows[0] : orderRows;
  if (orderError || !orderData) {
    alert(`Failed to place order: ${orderError?.message || 'Unknown error'}`);
    console.error(orderError);
    return;
  }

  const itemsPayload = cart.map(item => ({
    order_id: orderData.id,
    food_id: item.id,
    food_name: item.name,
    quantity: item.quantity,
    price: item.price
  }));

  const { error: itemsError } = await db.from('order_items').insert(itemsPayload);
  if (itemsError) {
    alert('Order saved, but failed to save items.');
    console.error(itemsError);
    return;
  }

  hasPlacedOrderInSession = true;

  if (orderMode === 'dine-in') {
    localStorage.setItem(CUSTOMER_NAME_KEY, customerName);
    if (orderData.table_number) {
      assignedTable = String(orderData.table_number);
    }
    saveSessionState();
    updateModeSummary();
    syncCustomerNameLock();
  }

  cart = [];
  saveCart();
  updateCart();
  cartDrawer.classList.remove('open');

  await loadMyOrders();
  const modeLabel = orderMode === 'dine-in' ? `Table ${assignedTable}` : 'Take-Out';
  showOrderPlacedCue(orderData.id, modeLabel);
  setTimeout(() => {
    focusMyOrdersPanel();
  }, 450);
});

loadSessionState();
loadSavedCart();
updateCart();
loadFoods();
loadMyOrders();
subscribeQueueRealtime();

if (orderMode === 'dine-in' && !assignedTable) {
  requestDineInTableFIFO();
}
