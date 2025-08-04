import type { Socket } from 'socket.io'
import GameService from './game_service.js'
import SocketService from './socket_service.js'

interface AuthenticatedSocket extends Socket {
  userId?: number
}

class WebSocketHandlers {
  /**
   * Configurar manejadores de eventos WebSocket específicos del juego
   */
  setupGameHandlers(socket: AuthenticatedSocket) {
    // 👈 EVENTOS ORIGINALES (con guión bajo)
    socket.on('request_card', async (data: { gameCode: string }) => {
      try {
        if (!socket.userId) {
          socket.emit('error', { message: 'No autenticado' })
          return
        }

        await GameService.requestCard(data.gameCode, socket.userId)
      } catch (error) {
        socket.emit('error', { message: error.message })
      }
    })

    socket.on('finish_turn', async (data: { gameCode: string }) => {
      try {
        if (!socket.userId) {
          socket.emit('error', { message: 'No autenticado' })
          return
        }

        await GameService.finishTurn(data.gameCode, socket.userId)
      } catch (error) {
        socket.emit('error', { message: error.message })
      }
    })

    socket.on('abandon_game', async (data: { gameCode: string }) => {
      try {
        if (!socket.userId) {
          socket.emit('error', { message: 'No autenticado' })
          return
        }

        await GameService.abandonGame(data.gameCode, socket.userId)
      } catch (error) {
        socket.emit('error', { message: error.message })
      }
    })

    // 👈 NUEVOS EVENTOS (con guión) - COMPATIBILIDAD CON FRONTEND
    socket.on('request-card-action', async (data: { gameCode: string }) => {
      try {
        if (!socket.userId) {
          socket.emit('error', { message: 'No autenticado' })
          return
        }

        // 🔧 CORREGIDO: Solo ejecutar sin guardar en variable
        await GameService.requestCard(data.gameCode, socket.userId)

        // Notificar al anfitrión
        SocketService.emitToGame(data.gameCode, 'card-request', {
          playerId: socket.userId,
          message: 'Solicita una carta',
          timestamp: new Date().toISOString()
        })
        
      } catch (error) {
        socket.emit('error', { message: error.message })
      }
    })

    socket.on('finish-turn-action', async (data: { gameCode: string }) => {
      try {
        if (!socket.userId) {
          socket.emit('error', { message: 'No autenticado' })
          return
        }

        // 🔧 CORREGIDO: Solo ejecutar la función
        await GameService.finishTurn(data.gameCode, socket.userId)

        // Emitir actualización del juego - obtener el estado actualizado
        try {
          // Obtener el estado del juego actualizado si es necesario
          // const updatedGame = await GameService.getGameByCode(data.gameCode)
          // SocketService.emitToGame(data.gameCode, 'game-updated', updatedGame)
          
          // Por ahora solo notificar que el turno terminó
          SocketService.emitToGame(data.gameCode, 'turn-finished', {
            playerId: socket.userId,
            timestamp: new Date().toISOString()
          })
        } catch (emitError) {
          console.error('Error emitiendo actualización del juego:', emitError)
        }
        
      } catch (error) {
        socket.emit('error', { message: error.message })
      }
    })

    // Enviar mensaje de chat (opcional para el juego)
    socket.on('send_message', (data: { gameCode: string, message: string }) => {
      if (!socket.userId || !data.message.trim()) {
        return
      }

      SocketService.emitToGame(data.gameCode, 'new_message', {
        userId: socket.userId,
        message: data.message.trim(),
        timestamp: new Date().toISOString()
      })
    })
  }

  /**
   * Manejar desconexión de usuario
   */
  handleDisconnection(socket: AuthenticatedSocket) {
    console.log(`❌ Usuario ${socket.userId} desconectado`)
    // Aquí podrías implementar lógica adicional como marcar al usuario como inactivo
    // o notificar a otros jugadores si estaba en una partida
  }
}

export default new WebSocketHandlers()