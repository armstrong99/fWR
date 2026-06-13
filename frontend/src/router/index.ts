import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/endpoints',
    },
    {
      path: '/endpoints',
      name: 'endpoints',
      component: () => import('@/views/EndpointsView.vue'),
    },
    {
      path: '/deliveries',
      name: 'deliveries',
      component: () => import('@/views/DeliveriesView.vue'),
    },
    {
      path: '/deliveries/:id',
      name: 'delivery-detail',
      component: () => import('@/views/DeliveryDetailView.vue'),
    },
  ],
})

export default router
