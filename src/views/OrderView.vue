<template>
  <div class="order-view">
    <h1 class="page-title">订单中心</h1>

    <div v-if="!ordersStore.orders.length" class="empty">
      <el-empty description="暂无订单">
        <el-button type="primary" @click="$router.push('/')">去预订</el-button>
      </el-empty>
    </div>

    <div v-else class="order-list">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="全部订单" name="all" />
        <el-tab-pane label="待支付" name="pending" />
        <el-tab-pane label="已支付" name="paid" />
        <el-tab-pane label="已取消" name="cancelled" />
      </el-tabs>

      <div v-for="order in filteredOrders" :key="order.id" class="order-card">
        <div class="order-header">
          <div class="order-meta">
            <span class="order-id">{{ order.id }}</span>
            <span class="order-time">{{ formatTime(order.createTime) }}</span>
            <el-tag v-if="order.cancelReason" type="info" effect="plain" size="small">
              取消原因：{{ order.cancelReason }}
            </el-tag>
          </div>
          <el-tag :type="statusType(order.status)">{{ order.status }}</el-tag>
        </div>

        <div class="order-body">
          <div class="order-icon">
            <el-icon size="28" color="#0066FF"><Tickets v-if="order.type === 'flight'" /><OfficeBuilding v-else /></el-icon>
          </div>
          <div class="order-info">
            <div class="order-name">{{ order.itemName }}</div>
            <div class="order-detail">预订平台: {{ order.platform }}</div>
            <div class="order-detail" v-if="order.passenger">乘机人: {{ order.passenger.name }}</div>
            <div class="order-detail" v-if="order.payMethod">支付方式: {{ payMethodLabel(order.payMethod) }}</div>
            <div class="order-detail" v-if="order.seatHeld && order.status === '待支付'" class="seat-held">
              <el-icon><Lock /></el-icon>
              <span>座位已锁定</span>
            </div>
          </div>
          <div class="order-price">
            <span class="amount">¥{{ order.price }}</span>
            <div v-if="order.status === '待支付'" class="countdown">
              <el-icon size="12"><Timer /></el-icon>
              <span>{{ getCountdownText(order.id) }}</span>
            </div>
          </div>
        </div>

        <div v-if="order.status === '待支付' && payingOrderId === order.id" class="pay-retry-panel">
          <el-divider />
          <div class="retry-title">
            <el-icon color="#e6a23c"><Warning /></el-icon>
            <span>请选择支付方式并完成支付</span>
          </div>
          <el-radio-group v-model="retryPayMethod" size="default">
            <el-radio label="alipay" border>支付宝</el-radio>
            <el-radio label="wechat" border>微信支付</el-radio>
            <el-radio label="card" border>银行卡</el-radio>
          </el-radio-group>
          <div v-if="payErrorMap[order.id]" class="pay-error-tip">
            <el-icon><WarningFilled /></el-icon>
            <span>{{ payErrorMap[order.id] }}</span>
          </div>
        </div>

        <div class="order-actions">
          <template v-if="order.status === '待支付'">
            <el-button
              v-if="payingOrderId !== order.id"
              type="primary"
              size="small"
              :loading="ordersStore.isPaymentProcessing(order.id)"
              :disabled="ordersStore.isPaymentProcessing(order.id)"
              @click="openPayPanel(order)"
            >
              {{ ordersStore.isPaymentProcessing(order.id) ? '支付中...' : '立即支付' }}
            </el-button>
            <el-button
              v-else
              type="primary"
              size="small"
              :loading="ordersStore.isPaymentProcessing(order.id)"
              :disabled="ordersStore.isPaymentProcessing(order.id)"
              @click="pay(order.id)"
            >
              {{ ordersStore.isPaymentProcessing(order.id) ? '支付处理中...' : '确认支付' }}
            </el-button>
            <el-button
              v-if="payingOrderId === order.id"
              size="small"
              @click="closePayPanel"
            >
              取消
            </el-button>
            <el-button
              v-if="payingOrderId !== order.id"
              size="small"
              @click="cancel(order.id)"
            >
              取消订单
            </el-button>
          </template>
          <el-button v-if="order.status === '已支付'" size="small" disabled>已完成</el-button>
          <el-button v-if="order.status === '已取消'" size="small" type="primary" plain @click="$router.push('/')">重新预订</el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, reactive } from 'vue'
import { useOrdersStore } from '../stores/orders'

const ordersStore = useOrdersStore()
const activeTab = ref('all')
const payingOrderId = ref(null)
const retryPayMethod = ref('alipay')
const payErrorMap = reactive({})
const countdownMap = reactive({})
let refreshTimer = null

const filteredOrders = computed(() => {
  if (activeTab.value === 'all') return ordersStore.orders
  if (activeTab.value === 'pending') return ordersStore.orders.filter(o => o.status === '待支付')
  if (activeTab.value === 'paid') return ordersStore.orders.filter(o => o.status === '已支付')
  if (activeTab.value === 'cancelled') return ordersStore.orders.filter(o => o.status === '已取消')
  return ordersStore.orders
})

const refreshCountdowns = () => {
  ordersStore.orders.forEach((order) => {
    if (order.status === '待支付') {
      countdownMap[order.id] = ordersStore.getOrderRemainingTime(order.id)
    }
  })
}

onMounted(() => {
  refreshCountdowns()
  refreshTimer = setInterval(refreshCountdowns, 1000)
})

onUnmounted(() => {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
})

function statusType(status) {
  if (status === '待支付') return 'warning'
  if (status === '已支付') return 'success'
  if (status === '已取消') return 'info'
  return ''
}

function formatTime(t) {
  if (!t) return ''
  const d = new Date(t)
  return `${d.getFullYear()}-${(d.getMonth()+1).toString().padStart(2,'0')}-${d.getDate().toString().padStart(2,'0')} ${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`
}

function payMethodLabel(method) {
  const map = { alipay: '支付宝', wechat: '微信支付', card: '银行卡' }
  return map[method] || method
}

function getCountdownText(id) {
  const ms = countdownMap[id] || 0
  if (ms <= 0) return '已超时'
  const totalSeconds = Math.floor(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

function openPayPanel(order) {
  payingOrderId.value = order.id
  retryPayMethod.value = order.payMethod || 'alipay'
  delete payErrorMap[order.id]
}

function closePayPanel() {
  payingOrderId.value = null
}

async function pay(id) {
  delete payErrorMap[id]
  try {
    await ordersStore.payOrder(id, retryPayMethod.value)
    ElMessage.success('支付成功')
    closePayPanel()
  } catch (err) {
    payErrorMap[id] = err.message
    ElMessage.error(err.message)
  }
}

function cancel(id) {
  ElMessageBox.confirm('确定要取消该订单吗？取消后已锁定的座位将被释放。', '取消订单', {
    confirmButtonText: '确定取消',
    cancelButtonText: '再想想',
    type: 'warning'
  }).then(() => {
    ordersStore.cancelOrder(id, '用户取消')
    ElMessage.info('订单已取消')
    if (payingOrderId.value === id) {
      closePayPanel()
    }
  }).catch(() => {})
}
</script>

<style scoped lang="scss">
.order-view {
  max-width: 900px;
  margin: 0 auto;
  padding: 20px;
}
.page-title { font-size: 24px; font-weight: 700; margin-bottom: 20px; }
.empty { padding: 60px 0; }
.order-list { margin-top: 16px; }
.order-card {
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.04);
  .order-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 12px;
    border-bottom: 1px solid #f0f0f0;
    margin-bottom: 12px;
    .order-meta {
      display: flex;
      gap: 12px;
      align-items: center;
      flex-wrap: wrap;
      .order-id { font-size: 13px; color: #606266; font-weight: 600; }
      .order-time { font-size: 12px; color: #909399; }
    }
  }
  .order-body {
    display: flex;
    gap: 16px;
    align-items: center;
    .order-icon {
      width: 48px; height: 48px;
      background: #f0f5ff;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .order-info {
      flex: 1;
      .order-name { font-size: 16px; font-weight: 600; }
      .order-detail { font-size: 12px; color: #909399; margin-top: 4px; }
      .seat-held {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: #52c41a;
        font-weight: 500;
      }
    }
    .order-price {
      text-align: right;
      .amount { font-size: 20px; font-weight: 700; color: #f56c6c; }
      .countdown {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-top: 4px;
        font-size: 12px;
        color: #d46b08;
        background: #fff7e6;
        padding: 2px 8px;
        border-radius: 4px;
      }
    }
  }
  .pay-retry-panel {
    margin-top: 12px;
    .retry-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 14px;
      font-weight: 600;
      margin-bottom: 12px;
      color: #e6a23c;
    }
    .pay-error-tip {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 12px;
      padding: 8px 12px;
      background: #fff1f0;
      color: #cf1322;
      border-radius: 6px;
      font-size: 13px;
    }
  }
  .order-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid #f0f0f0;
  }
}
</style>
