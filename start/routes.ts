/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import router from '@adonisjs/core/services/router'
import { middleware } from './kernel.js'

const AuthController = () => import('#controllers/auth_controller')
const GamesController = () => import('#controllers/games_controller')

// Rutas de autenticación (públicas)
router.group(() => {
  router.post('/register', [AuthController, 'register'])
  router.post('/login', [AuthController, 'login'])
}).prefix('/api/auth')

// Rutas protegidas (requieren autenticación)
router.group(() => {
  // Rutas de usuario
  router.get('/me', [AuthController, 'me'])
  router.post('/logout', [AuthController, 'logout'])
  
  // Rutas de partidas
  router.post('/games', [GamesController, 'create'])
  router.post('/games/join', [GamesController, 'join'])
  router.post('/games/start', [GamesController, 'start'])
  router.get('/games/:gameCode', [GamesController, 'show'])
  router.post('/games/request-card', [GamesController, 'requestCard'])
  router.post('/games/approve-card', [GamesController, 'approveCard']) // 👈 NUEVO
  router.post('/games/reject-card', [GamesController, 'rejectCard'])   // 👈 NUEVO
  router.post('/games/finish-turn', [GamesController, 'finishTurn'])
  router.post('/games/abandon', [GamesController, 'abandon'])
}).prefix('/api').use(middleware.auth())
