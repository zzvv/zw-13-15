<template>
  <div class="booking-view">
    <div class="booking-inner">
      <h1 class="page-title">填写订单</h1>

      <el-steps :active="step" finish-status="success" class="booking-steps">
        <el-step title="确认信息" />
        <el-step title="填写乘机人" />
        <el-step title="支付确认" />
      </el-steps>

      <div v-if="step === 0" class="step-content">
        <div class="info-card">
          <h3>{{ isFlight ? '航班信息' : '酒店信息' }}</h3>
          <div v-if="isFlight && item" class="flight-summary">
            <div class="airline">{{ item.airline.name }} {{ item.flightNo }}</div>
            <div class="time-row">
              <span class="time">{{ item.departTime }}</span>
              <el-icon class="arrow"><Right /></el-icon>
              <span class="time">{{ item.arriveTime }}</span>
            </div>
            <div class="airport-row">
              <span>{{ item.from.airport }}</span>
              <span>{{ item.to.airport }}</span>
            </div>
            <div class="meta">{{ item.date }} · {{ item.duration }} · {{ item.stops === 0 ? '直飞' : item.stops + '次经停' }}</div>
          </div>
          <div v-else-if="item" class="hotel-summary">
            <div class="hotel-name">{{ item.name }}</div>
            <div class="hotel-meta">{{ item.star }}星 · {{ item.address }}</div>
          </div>
        </div>

        <div class="info-card">
          <h3>价格明细</h3>
          <div class="price-detail">
            <div class="row">
              <span>{{ isFlight ? '机票' : '房费' }}（1人）</span>
              <span>¥{{ route.query.price }}</span>
            </div>
            <div class="row">
              <span>税费</span>
              <span>¥{{ Math.round(route.query.price * 0.1) }}</span>
            </div>
            <div class="row total">
              <span>应付总额</span>
              <span class="amount">¥{{ totalPrice }}</span>
            </div>
          </div>
        </div>

        <div class="info-card">
          <h3>预订平台</h3>
          <div class="platform-tag">{{ route.query.platform }}</div>
        </div>

        <div class="step-actions">
          <el-button type="primary" size="large" @click="step = 1">下一步</el-button>
        </div>
      </div>

      <div v-else-if="step === 1" class="step-content">
        <div class="info-card">
          <h3>乘机人信息</h3>
          <el-form :model="passengerForm" label-width="100px">
            <el-form-item label="姓名">
              <el-input v-model="passengerForm.name" placeholder="请输入姓名" />
            </el-form-item>
            <el-form-item label="手机号">
              <el-input v-model="passengerForm.phone" placeholder="请输入手机号" />
            </el-form-item>
            <el-form-item label="证件类型">
              <el-select v-model="passengerForm.idType" style="width: 100%">
                <el-option label="身份证" value="idcard" />
                <el-option label="护照" value="passport" />
              </el-select>
            </el-form-item>
            <el-form-item label="证件号码">
              <el-input v-model="passengerForm.idNumber" placeholder="请输入证件号码" />
            </el-form-item>
          </el-form>
        </div>

        <div class="step-actions">
          <el-button @click="step = 0">上一步</el-button>
          <el-button type="primary" size="large" @click="step = 2">下一步</el-button>
        </div>
      </div>

      <div v-else-if="step === 2" class="step-content">
        <div class="info-card pay-card">
          <h3>支付订单</h3>
          <div v-if="currentOrderId" class="countdown-bar">
            <el-icon><Timer /></el-icon>
            <span>请在 <b class="time-left">{{ countdownText }}</b> 内完成支付，超时订单将自动取消</span>
          </div>
          <div class="pay-amount">
            <span class="label">应付金额</span>
            <span class="amount">¥{{ totalPrice }}</span>
          </div>
          <div class="pay-platform">通过 {{ route.query.platform }} 预订</div>
          <div v-if="payError" class="pay-error">
            <el-icon><WarningFilled /></el-icon>
            <span>{{ payError }}</span>
          </div>
          <el-divider />
          <h4 class="pay-method-title">选择支付方式</h4>
          <el-radio-group v-model="payMethod" class="pay-method-group">
            <el-radio label="alipay" border>
              <span class="pay-label">支付宝</span>
            </el-radio>
            <el-radio label="wechat" border>
              <span class="pay-label">微信支付</span>
            </el-radio>
            <el-radio label="card" border>
              <span class="pay-label">银行卡</span>
            </el-radio>
          </el-radio-group>
        </div>

        <div class="step-actions">
          <el-button :disabled="isSubmitting || isPaying" @click="step = 1">上一步</el-button>
          <el-button
            type="primary"
            size="large"
            :loading="isSubmitting || isPaying"
            :disabled="isSubmitting || isPaying"
            @click="submitOrder"
          >
            {{ isPaying ? '支付处理中...' : (isSubmitting ? '提交订单中...' : '确认支付') }}
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useOrdersStore } from '../stores/orders'
import { generateFlights } from '../data/mockFlights'
import { generateHotels } from '../data/mockHotels'
import dayjs from 'dayjs'

const route = useRoute()
const router = useRouter()
const ordersStore = useOrdersStore()

const step = ref(0)
const payMethod = ref('alipay')
const isSubmitting = ref(false)
const isPaying = ref(false)
const currentOrderId = ref(null)
const countdownMs = ref(0)
const payError = ref('')
let countdownTimer = null

const isFlight = computed(() => route.params.type === 'flight')
const totalPrice = computed(() => {
  const price = Number(route.query.price) || 0
  return price + Math.round(price * 0.1)
})

const item = computed(() => {
  if (isFlight.value) {
    const all = generateFlights('北京', '上海', '2024-07-01')
    return all.find(f => f.id === route.params.id)
  } else {
    const all = generateHotels('上海')
    return all.find(h => h.id === route.params.id)
  }
})

const passengerForm = ref({
  name: '',
  phone: '',
  idType: 'idcard',
  idNumber: ''
})

const countdownText = computed(() => {
  if (!countdownMs.value) return '00:00'
  const totalSeconds = Math.floor(countdownMs.value / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
})

const startCountdown = () => {
  stopCountdown()
  const tick = () => {
    if (!currentOrderId.value) return
    const remaining = ordersStore.getOrderRemainingTime(currentOrderId.value)
    countdownMs.value = remaining
    if (remaining <= 0) {
      stopCountdown()
      ElMessage.warning('订单已超时，请重新下单')
      router.push('/orders')
    }
  }
  tick()
  countdownTimer = setInterval(tick, 1000)
}

const stopCountdown = () => {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

watch(currentOrderId, (newId) => {
  if (newId) {
    startCountdown()
  } else {
    stopCountdown()
  }
})

onUnmounted(() => {
  stopCountdown()
})

async function submitOrder() {
  payError.value = ''

  if (!currentOrderId.value) {
    if (isSubmitting.value) return
    isSubmitting.value = true

    try {
      const orderData = {
        type: route.params.type,
        itemId: route.params.id,
        itemName: item.value ? (isFlight.value ? item.value.airline.name + ' ' + item.value.flightNo : item.value.name) : '',
        platform: route.query.platform,
        price: totalPrice.value,
        passenger: { ...passengerForm.value },
        payMethod: payMethod.value
      }

      const result = ordersStore.addOrder(orderData)

      if (result._isDuplicate) {
        ElMessage.warning('您有相同的待支付订单，请前往订单中心支付')
        currentOrderId.value = result.id
        isSubmitting.value = false
        return
      }

      currentOrderId.value = result.id
      ElMessage.success('订单已创建，座位已锁定')
      isSubmitting.value = false
    } catch (err) {
      isSubmitting.value = false
      ElMessage.error('订单创建失败：' + err.message)
      return
    }
  }

  if (isPaying.value) return
  isPaying.value = true

  try {
    await ordersStore.payOrder(currentOrderId.value, payMethod.value)
    stopCountdown()
    ElMessage.success('支付成功')
    router.push('/orders')
  } catch (err) {
    payError.value = err.message
    ElMessage.error(err.message)
  } finally {
    isPaying.value = false
  }
}
</script>

<style scoped lang="scss">
.booking-view {
  max-width: 800px;
  margin: 0 auto;
  padding: 20px;
}
.page-title { font-size: 24px; font-weight: 700; margin-bottom: 20px; }
.booking-steps { margin-bottom: 30px; }
.info-card {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.04);
  h3 { font-size: 16px; font-weight: 700; margin-bottom: 16px; }
}
.flight-summary {
  .airline { font-size: 16px; font-weight: 600; margin-bottom: 8px; }
  .time-row {
    display: flex;
    align-items: center;
    gap: 12px;
    .time { font-size: 24px; font-weight: 700; }
    .arrow { color: #c0c4cc; }
  }
  .airport-row {
    display: flex;
    justify-content: space-between;
    max-width: 280px;
    font-size: 13px;
    color: #909399;
    margin-top: 4px;
  }
  .meta { font-size: 13px; color: #909399; margin-top: 8px; }
}
.hotel-summary {
  .hotel-name { font-size: 18px; font-weight: 700; }
  .hotel-meta { font-size: 13px; color: #909399; margin-top: 4px; }
}
.price-detail {
  .row {
    display: flex;
    justify-content: space-between;
    padding: 8px 0;
    font-size: 14px;
    color: #606266;
    &.total {
      border-top: 1px dashed #e4e7ed;
      margin-top: 8px;
      padding-top: 12px;
      font-size: 16px;
      font-weight: 700;
      .amount { color: #f56c6c; font-size: 22px; }
    }
  }
}
.platform-tag {
  display: inline-block;
  padding: 4px 12px;
  background: #f0f5ff;
  color: #0066FF;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
}
.pay-card {
  text-align: center;
  .countdown-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 10px 16px;
    margin-bottom: 16px;
    background: #fff7e6;
    color: #d46b08;
    border-radius: 8px;
    font-size: 13px;
    .time-left {
      color: #f5222d;
      font-size: 15px;
      margin: 0 4px;
    }
  }
  .pay-amount {
    margin: 20px 0;
    .label { display: block; font-size: 13px; color: #909399; margin-bottom: 8px; }
    .amount { font-size: 40px; font-weight: 700; color: #f56c6c; }
  }
  .pay-platform { font-size: 13px; color: #606266; margin-bottom: 16px; }
  .pay-error {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 10px 16px;
    margin-bottom: 12px;
    background: #fff1f0;
    color: #cf1322;
    border-radius: 8px;
    font-size: 13px;
  }
  .pay-method-title {
    font-size: 14px;
    font-weight: 600;
    margin-bottom: 12px;
    color: #303133;
  }
  .pay-method-group {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    justify-content: center;
    :deep(.el-radio) {
      margin: 0;
    }
    .pay-label {
      padding: 0 8px;
    }
  }
}
.step-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 24px;
}
</style>
