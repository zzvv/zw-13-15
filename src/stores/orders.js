import { defineStore } from 'pinia'
import { ref, onMounted, onUnmounted } from 'vue'
import dayjs from 'dayjs'

const PAY_TIMEOUT_MINUTES = 15

export const useOrdersStore = defineStore('orders', () => {
  const orders = ref(JSON.parse(localStorage.getItem('orders') || '[]'))
  const pendingPayments = ref(new Set())
  let checkTimer = null

  const markOrderCancelled = (order, reason, cancelTime) => {
    if (!order || order.status !== '待支付') return false
    order.status = '已取消'
    order.cancelReason = reason
    order.cancelTime = cancelTime || new Date().toISOString()
    order.seatHeld = false
    return true
  }

  const checkExpiredOrders = () => {
    const now = dayjs()
    let changed = false
    orders.value.forEach((order) => {
      if (order.status === '待支付') {
        const createTime = dayjs(order.createTime)
        const expireTime = createTime.add(PAY_TIMEOUT_MINUTES, 'minute')
        if (now.isAfter(expireTime)) {
          if (markOrderCancelled(order, '支付超时', now.toISOString())) {
            changed = true
          }
        }
      }
    })
    if (changed) {
      persist()
    }
  }

  const startCheckTimer = () => {
    if (checkTimer) return
    checkTimer = setInterval(checkExpiredOrders, 1000)
    checkExpiredOrders()
  }

  const stopCheckTimer = () => {
    if (checkTimer) {
      clearInterval(checkTimer)
      checkTimer = null
    }
  }

  const generateOrderKey = (order) => {
    const passengerKey = order.passenger
      ? `${order.passenger.name}-${order.passenger.idType}-${order.passenger.idNumber}`
      : ''
    return `${order.type}-${order.itemId}-${order.platform}-${passengerKey}`
  }

  const hasPendingDuplicate = (order) => {
    const key = generateOrderKey(order)
    return orders.value.some((o) => {
      if (o.status !== '待支付') return false
      return generateOrderKey(o) === key
    })
  }

  const getPendingOrder = (order) => {
    const key = generateOrderKey(order)
    return orders.value.find((o) => {
      if (o.status !== '待支付') return false
      return generateOrderKey(o) === key
    })
  }

  const addOrder = (order) => {
    if (hasPendingDuplicate(order)) {
      const existing = getPendingOrder(order)
      return { ...existing, _isDuplicate: true }
    }

    const newOrder = {
      ...order,
      id: 'ORD' + Date.now().toString(36).toUpperCase(),
      status: '待支付',
      createTime: new Date().toISOString(),
      payMethod: order.payMethod || null,
      seatHeld: true
    }
    orders.value.unshift(newOrder)
    persist()
    return newOrder
  }

  const isPaymentProcessing = (id) => {
    return pendingPayments.value.has(id)
  }

  const payOrder = (id, payMethod) => {
    if (pendingPayments.value.has(id)) {
      return Promise.reject(new Error('支付处理中，请稍候'))
    }

    const order = orders.value.find((o) => o.id === id)
    if (!order) {
      return Promise.reject(new Error('订单不存在'))
    }
    if (order.status !== '待支付') {
      return Promise.reject(new Error('订单状态不允许支付'))
    }
    if (isOrderExpired(order)) {
      markOrderCancelled(order, '支付超时')
      persist()
      return Promise.reject(new Error('订单已超时，请重新下单'))
    }

    pendingPayments.value.add(id)
    order.payMethod = payMethod || order.payMethod

    return new Promise((resolve, reject) => {
      setTimeout(() => {
        pendingPayments.value.delete(id)
        const success = Math.random() > 0.3
        if (success) {
          order.status = '已支付'
          order.payTime = new Date().toISOString()
          order.seatHeld = false
          persist()
          resolve(order)
        } else {
          order.payFailTime = new Date().toISOString()
          persist()
          reject(new Error('支付失败，请更换支付方式重试'))
        }
      }, 1500)
    })
  }

  const cancelOrder = (id, reason = '用户取消') => {
    const order = orders.value.find((o) => o.id === id)
    const result = markOrderCancelled(order, reason)
    if (result) {
      persist()
    }
    return result
  }

  const isOrderExpired = (order) => {
    if (!order || order.status !== '待支付') return false
    const createTime = dayjs(order.createTime)
    const expireTime = createTime.add(PAY_TIMEOUT_MINUTES, 'minute')
    return dayjs().isAfter(expireTime)
  }

  const getOrderRemainingTime = (id) => {
    const order = orders.value.find((o) => o.id === id)
    if (!order || order.status !== '待支付') return 0
    const createTime = dayjs(order.createTime)
    const expireTime = createTime.add(PAY_TIMEOUT_MINUTES, 'minute')
    const diff = expireTime.diff(dayjs())
    return Math.max(0, diff)
  }

  const persist = () => {
    localStorage.setItem('orders', JSON.stringify(orders.value))
  }

  onMounted(() => {
    startCheckTimer()
  })

  onUnmounted(() => {
    stopCheckTimer()
  })

  startCheckTimer()

  return {
    orders,
    addOrder,
    payOrder,
    cancelOrder,
    isOrderExpired,
    getOrderRemainingTime,
    isPaymentProcessing,
    PAY_TIMEOUT_MINUTES
  }
})
