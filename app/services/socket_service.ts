import { Server } from 'socket.io'
import type { Socket } from 'socket.io'
import WebSocketHandlers from './websocket_handlers.js'

interface AuthenticatedSocket extends Socket {
  userId?: number
}

class SocketService {
  private io: Server | null = null
  private connectedUsers: Map<number, string> = new Map()

  init(_httpServer?: any) {
    // 🔧 CREAR SERVIDOR INDEPENDIENTE EN PUERTO 3334
    this.io = new Server(3334, {
      cors: {
        origin: ["http://localhost:4200", "http://127.0.0.1:4200"],
        methods: ["GET", "POST"],
        credentials: true
      },
      transports: ['websocket', 'polling'],
      allowEIO3: true
    })

    this.setupEventHandlers()
    console.log('🔌 Socket.IO server initialized on port 3334')
    console.log('🔗 WebSocket endpoint: ws://localhost:3334/socket.io/')
    return this.io
  }

  private setupEventHandlers() {
    if (!this.io) return

    this.io.on('connection', (socket: AuthenticatedSocket) => {
      console.log(`🔌 Usuario conectado: ${socket.id}`)

      // 👈 MANEJAR AUTENTICACIÓN
      socket.on('authenticate', (data: { userId: number }) => {
        socket.userId = data.userId
        this.connectedUsers.set(data.userId, socket.id)
        socket.join(`user:${data.userId}`)
        console.log(`✅ Usuario ${data.userId} autenticado con socket ${socket.id}`)
        
        // Configurar manejadores específicos del juego
        WebSocketHandlers.setupGameHandlers(socket)
      })

      // 👈 EVENTOS ORIGINALES (con guión bajo) - MANTENIDOS
      socket.on('join_game', (data: { gameCode: string }) => {
        socket.join(`game:${data.gameCode}`)
        console.log(`🎮 Usuario ${socket.userId} se unió a la partida ${data.gameCode}`)
        
        // Notificar a otros en la sala
        socket.to(`game:${data.gameCode}`).emit('player_joined', {
          userId: socket.userId,
          gameCode: data.gameCode,
          timestamp: new Date().toISOString()
        })
      })

      socket.on('leave_game', (data: { gameCode: string }) => {
        socket.leave(`game:${data.gameCode}`)
        console.log(`🚪 Usuario ${socket.userId} salió de la partida ${data.gameCode}`)
        
        socket.to(`game:${data.gameCode}`).emit('player_left', {
          userId: socket.userId,
          gameCode: data.gameCode,
          timestamp: new Date().toISOString()
        })
      })

      // 👈 NUEVOS EVENTOS (con guión) - PARA COMPATIBILIDAD
      socket.on('join-game', (data: { gameCode: string, userId: number }) => {
        socket.join(`game:${data.gameCode}`)
        console.log(`🎮 Usuario ${data.userId} se unió al juego ${data.gameCode}`)
        
        socket.to(`game:${data.gameCode}`).emit('player-joined', {
          userId: data.userId,
          message: 'Un nuevo jugador se ha unido'
        })
      })

      socket.on('leave-game', (data: { gameCode: string, userId: number }) => {
        socket.leave(`game:${data.gameCode}`)
        console.log(`🚪 Usuario ${data.userId} salió del juego ${data.gameCode}`)
        
        socket.to(`game:${data.gameCode}`).emit('player-left', {
          userId: data.userId,
          message: 'Un jugador ha dejado la partida'
        })
      })

      socket.on('request-card', (data: { gameCode: string, playerId: number, message: string }) => {
        console.log(`🃏 Solicitud de carta en juego ${data.gameCode} por jugador ${data.playerId}`)
        
        socket.to(`game:${data.gameCode}`).emit('card-request', {
          playerId: data.playerId,
          message: data.message,
          timestamp: new Date().toISOString()
        })
      })

      socket.on('card-response', (data: { gameCode: string, playerId: number, approved: boolean, card?: any }) => {
        console.log(`📋 Respuesta de carta: ${data.approved ? 'Aprobada' : 'Rechazada'} para jugador ${data.playerId}`)
        
        socket.to(`game:${data.gameCode}`).emit('card-response', {
          playerId: data.playerId,
          approved: data.approved,
          card: data.card,
          timestamp: new Date().toISOString()
        })
      })

      socket.on('game-update', (data: { gameCode: string, gameState: any }) => {
        console.log(`🔄 Actualizando estado del juego: ${data.gameCode}`)
        socket.to(`game:${data.gameCode}`).emit('game-updated', data.gameState)
      })

      socket.on('disconnect', () => {
        if (socket.userId) {
          this.connectedUsers.delete(socket.userId)
          WebSocketHandlers.handleDisconnection(socket)
        }
        console.log(`❌ Usuario desconectado: ${socket.id}`)
      })
    })
  }

  getIO(): Server {
    if (!this.io) {
      throw new Error('Socket.IO not initialized')
    }
    return this.io
  }

  // Emitir a una sala específica (partida)
  emitToGame(gameCode: string, event: string, data: any) {
    if (this.io) {
      this.io.to(`game:${gameCode}`).emit(event, data)
      console.log(`📡 Emitido '${event}' a game:${gameCode}`)
    }
  }

  // Emitir a un usuario específico
  emitToUser(userId: number, event: string, data: any) {
    if (this.io) {
      this.io.to(`user:${userId}`).emit(event, data)
      console.log(`📡 Emitido '${event}' a user:${userId}`)
    }
  }

  // Verificar si un usuario está conectado
  isUserConnected(userId: number): boolean {
    return this.connectedUsers.has(userId)
  }

  // Obtener socket ID de un usuario
  getUserSocketId(userId: number): string | undefined {
    return this.connectedUsers.get(userId)
  }

  // Obtener usuarios conectados
  getConnectedUsers(): Map<number, string> {
    return this.connectedUsers
  }
}

export default new SocketService()