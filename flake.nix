{
  description = "Nine Men's Morris web game development environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
  };

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          name = "nine-men-morris-dev";
          packages = with pkgs; [
            nodejs_22
            git
          ];
          shellHook = ''
            echo "Nine Men's Morris dev shell (Node $(node -v), npm $(npm -v))"
          '';
        };
      });
    };
}
