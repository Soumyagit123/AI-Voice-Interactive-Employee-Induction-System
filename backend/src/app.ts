import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { pluginManager } from './core/plugins/PluginManager';
import orientationRoutes from './api/routes/orientation.routes';
import sessionRoutes from './api/routes/session.routes';
import employeeRoutes from './api/routes/employee.routes';
import sttRoutes from './api/routes/stt.routes';
import documentsRoutes from './api/routes/documents';
import orientationAdminRoutes from './api/routes/orientation-admin.routes';
import { OrientationGateway } from './api/websocket/OrientationGateway';
import { RealtimeVoiceGateway } from './api/websocket/RealtimeVoiceGateway';
import { OrientationVoiceGateway } from './api/websocket/OrientationVoiceGateway';
import { EconomyVoiceGateway } from './api/websocket/EconomyVoiceGateway';
import { EconomyOrientationGateway } from './api/websocket/EconomyOrientationGateway';
import { realtimeVoiceService } from './services/RealtimeVoiceService';
import { orientationRealtimeService } from './services/orientation-realtime';
import { economyOrientationService } from './services/economy-orientation';
import { errorHandler, notFoundHandler } from './api/middleware/errorHandler';

import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../.env.backend') });

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || ['http://localhost:3000', 'http://localhost:3001'],
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static audio files
app.use('/audio', express.static('output'));

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    plugins: {
      tts: pluginManager.getRegistry().countByType('tts'),
      stt: pluginManager.getRegistry().countByType('stt'),
    },
  });
});

// API Routes
app.get('/api/test', (req, res) => {
  res.json({ message: 'Voice Podcast AI Backend is running!' });
});

// Register API routes
app.use('/api/orientation', orientationRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/stt', sttRoutes);
app.use('/api/admin/orientation', orientationAdminRoutes);

// 404 handler
app.use(notFoundHandler);

// Error handling middleware
app.use(errorHandler);

// Create HTTP server
const server = createServer(app);

// Initialize WebSocket Gateways (they handle their own upgrade events)
const orientationGateway = new OrientationGateway(server);
const realtimeVoiceGateway = new RealtimeVoiceGateway(server);
const orientationVoiceGateway = new OrientationVoiceGateway(server);
const economyVoiceGateway = new EconomyVoiceGateway(server);
const economyOrientationGateway = new EconomyOrientationGateway(server);

// Initialize and start server
async function startServer() {
  try {
    console.log('🚀 Starting Voice Podcast AI Backend...\n');

    // Load plugins
    console.log('📦 Loading plugins...');
    await pluginManager.loadAll();

    // Start server
    server.listen(PORT, () => {
      console.log('\n✅ Server started successfully!');
      console.log(`🌐 HTTP Server: http://localhost:${PORT}`);
      console.log(`🔌 WebSocket Server: ws://localhost:${PORT}/ws`);
      console.log(`🎙️ Orientation Voice: ws://localhost:${PORT}/ws/orientation-voice`);
      console.log(`💰 Economy Voice: ws://localhost:${PORT}/ws/economy-voice (10x cheaper!)`);
      console.log(`💰 Economy Pari: ws://localhost:${PORT}/ws/economy-orientation-voice (10x cheaper!)`);
      console.log(`🎵 Audio Files: http://localhost:${PORT}/audio`);
      console.log('\n📊 Ready to handle orientation sessions!\n');
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      console.log('\n🛑 SIGTERM received, shutting down gracefully...');
      await pluginManager.cleanup();
      realtimeVoiceService.shutdown();
      orientationRealtimeService.shutdown();
      realtimeVoiceGateway.shutdown();
      orientationVoiceGateway.shutdown();
      economyVoiceGateway.shutdown();
      economyOrientationGateway.shutdown();
      server.close(() => {
        console.log('✅ Server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
startServer();

export default app;
