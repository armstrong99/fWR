import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'

server.errorHandler(() => import('#middleware/exception_handler'))
server.use([() => import('@adonisjs/core/bodyparser_middleware')])

router.use([() => import('#middleware/container_bindings_middleware')])

export const middleware = router.named({
  auth: () => import('#middleware/auth_middleware'),
})
