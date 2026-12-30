export interface ChatMessage {
  id: string;
  tripId: string;
  senderId: string;
  senderName: string | null;
  body: string;
  createdAt: string;
}

export interface MessagesPage {
  messages: ChatMessage[];
  nextCursor: string | null;
}