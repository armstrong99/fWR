import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const EndpointsController = () => import('#controllers/endpoints_controller')
const EventsController = () => import('#controllers/events_controller')
const DeliveriesController = () => import('#controllers/deliveries_controller')
const MetricsController = () => import('#controllers/metrics_controller')

router.get('/', async ({ response }) => {
  return response.json({ service: 'Webhook Relay', version: '1.0.0' })
})

router
  .group(() => {
    router.post('/endpoints', [EndpointsController, 'store'])
    router.get('/endpoints', [EndpointsController, 'index'])
    router.delete('/endpoints/:id', [EndpointsController, 'destroy'])

    router.post('/events', [EventsController, 'store'])

    router.get('/deliveries', [DeliveriesController, 'index'])
    router.get('/deliveries/:id', [DeliveriesController, 'show'])
    router.post('/deliveries/:id/retry', [DeliveriesController, 'retry'])

    router.get('/metrics', [MetricsController, 'index'])
  })
  .prefix('/api')
  .use(middleware.auth())
