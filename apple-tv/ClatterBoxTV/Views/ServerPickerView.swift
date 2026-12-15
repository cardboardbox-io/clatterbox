import SwiftUI

/// First-run screen: pick a ClatterBox server found with Bonjour, or type an address.
struct ServerPickerView: View {
    @Environment(AppModel.self) private var model
    @State private var manualAddress = ""

    var body: some View {
        VStack(spacing: 48) {
            VStack(spacing: 12) {
                Text("ClatterBox.")
                    .font(.system(size: 96, weight: .heavy))
                Text("Choose your ClatterBox server")
                    .font(.title3)
                    .foregroundStyle(.secondary)
            }

            VStack(spacing: 20) {
                if model.browser.servers.isEmpty {
                    ProgressView()
                    Text("Looking for servers on your network…")
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(model.browser.servers) { server in
                        Button {
                            model.select(.bonjour(name: server.name))
                        } label: {
                            Label(server.name, systemImage: "server.rack")
                                .frame(width: 900, alignment: .leading)
                        }
                    }
                }
                if let problem = model.browser.problem {
                    Text(problem)
                        .font(.callout)
                        .foregroundStyle(.orange)
                }
            }

            VStack(spacing: 16) {
                Text("Or enter its address")
                    .font(.headline)
                    .foregroundStyle(.secondary)
                HStack(spacing: 24) {
                    TextField("192.168.1.20:7676", text: $manualAddress)
                        .keyboardType(.URL)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .frame(width: 640)
                    Button("Connect") {
                        if let url = ServerChoice.url(from: manualAddress) {
                            model.select(.manual(url: url))
                        }
                    }
                    .disabled(ServerChoice.url(from: manualAddress) == nil)
                }
            }
        }
        .padding(80)
    }
}
