import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { buildApiUrl } from './api-config';
import {
  CreatePlaylistPayload,
  CreateSolicitudPayload,
  DjProfile,
  GuestRoomResponse,
  Playlist,
  Solicitud,
  SolicitudPage,
} from './models';

@Injectable({ providedIn: 'root' })
export class GuestRoomService {
  private readonly http = inject(HttpClient);

  getRoom(roomId: string, guestToken: string): Observable<GuestRoomResponse> {
    return this.http.get<GuestRoomResponse>(buildApiUrl(`/guest/rooms/${roomId}`), {
      headers: guestHeaders(guestToken),
    });
  }

  listRequests(roomId: string, guestToken: string, page: number, pageSize = 20): Observable<SolicitudPage> {
    return this.http.get<SolicitudPage>(buildApiUrl(`/guest/rooms/${roomId}/requests`), {
      headers: guestHeaders(guestToken),
      params: { page, pageSize },
    });
  }

  createRequest(roomId: string, guestToken: string, payload: CreateSolicitudPayload): Observable<Solicitud> {
    return this.http.post<Solicitud>(buildApiUrl(`/guest/rooms/${roomId}/requests`), payload, {
      headers: guestHeaders(guestToken),
    });
  }

  createPlaylist(roomId: string, guestToken: string, payload: CreatePlaylistPayload): Observable<Playlist> {
    return this.http.post<Playlist>(buildApiUrl(`/guest/rooms/${roomId}/playlists`), payload, {
      headers: guestHeaders(guestToken),
    });
  }

  getDjProfile(roomId: string, guestToken: string): Observable<DjProfile> {
    return this.http.get<DjProfile>(buildApiUrl(`/guest/rooms/${roomId}/dj`), {
      headers: guestHeaders(guestToken),
    });
  }
}

function guestHeaders(guestToken: string): HttpHeaders {
  return new HttpHeaders({ 'X-Guest-Token': guestToken });
}
